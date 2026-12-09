// Path: ums-app/src/pages/Tasks.tsx
// Purpose: Live Task management with cross-module navigation, project filter, and Maker-Checker workflow.

import { useEffect, useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext, useLocation, useNavigate } from 'react-router-dom';
import { listen } from '@tauri-apps/api/event';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { List, LayoutGrid, Plus, AlertTriangle, Briefcase, Archive, X, Save, Trash2, RefreshCw, ExternalLink, Filter } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface Task {
    id: string;
    title: string;
    description: string;
    category: string;
    status: string;
    priority: string;
    assignee_id: string;
    created_by: string;
    project_id: string | null;
    due_date: string | null;
    completed_at: string | null;
    archived: boolean;
    blocked_reason: string | null;
    updated_at: string;
}

interface RosterUser {
    id: string;
    name: string;
    role: string;
}

interface ProjectStub {
    id: string;
    name: string;
}

const AVATAR_COLORS = ['#EB6F65', '#4a3b6b', '#2BB673', '#F5AB82', '#6ee7a0', '#9B59B6', '#4B9CD3', '#D4A017'];

const KANBAN_COLUMNS = [
    { id: 'todo', title: 'To Do' },
    { id: 'in_progress', title: 'In Progress' },
    { id: 'in_review', title: 'In Review' },
    { id: 'blocked', title: 'Blocked' },
    { id: 'done', title: 'Done' },
];

type OwnerFilter = 'all' | 'mine';

export default function Tasks() {
    const { user } = useOutletContext<any>();
    const { toast } = useToast();
    const location = useLocation();
    const navigate = useNavigate();
    const orgId = (user?.org || '').replace(/ /g, '_');

    const [tasks, setTasks] = useState<Task[]>([]);
    const [roster, setRoster] = useState<RosterUser[]>([]);
    const [projects, setProjects] = useState<ProjectStub[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [viewMode, setViewMode] = useState<'list' | 'board'>(() => {
        return (localStorage.getItem('ums-tasks-view') as 'list' | 'board') || 'list';
    });
    const [showArchived, setShowArchived] = useState(false);
    const [projectFilter, setProjectFilter] = useState<string>('');
    const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('all');

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newTask, setNewTask] = useState({ title: '', category: 'office', priority: 'medium', assignee_id: '', due_date: '', project_id: '' });

    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [editTask, setEditTask] = useState<Task | null>(null);

    const pendingActionRef = useRef<{ openTaskId?: string; filterProjectId?: string } | null>(null);

    useEffect(() => {
        localStorage.setItem('ums-tasks-view', viewMode);
    }, [viewMode]);

    useEffect(() => {
        const state = location.state as any;
        if (!state) return;
        if (state.openTaskId || state.filterProjectId) {
            pendingActionRef.current = {
                openTaskId: state.openTaskId,
                filterProjectId: state.filterProjectId,
            };
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location.state, navigate]);

    const fetchTasks = async (force = false) => {
        if (force) setIsRefreshing(true);
        try {
            const raw = await invoke<string>('read_tasks', { orgId, forceRefresh: force });
            const parsed = JSON.parse(raw);
            setTasks(parsed.tasks || []);
        } catch (err) {
            toast(`Failed to load tasks: ${err}`, 'error');
        } finally {
            setLoading(false);
            if (force) setIsRefreshing(false);
        }
    };

    const fetchRoster = async () => {
        try {
            const raw = await invoke<string>('fetch_autentico_users');
            setRoster(JSON.parse(raw));
        } catch (err) {
            // Non-fatal: assignee dropdown will be empty. Console for debugging, no toast.
            console.warn('Roster unavailable:', err);
        }
    };

    const fetchProjects = async () => {
        try {
            const raw = await invoke<string>('read_projects', { orgId, forceRefresh: false });
            const parsed = JSON.parse(raw);
            setProjects((parsed.projects || []).filter((p: any) => !p.archived).map((p: any) => ({ id: p.id, name: p.name })));
        } catch (err) {
            console.error('Failed to load projects', err);
        }
    };

    useEffect(() => {
        fetchTasks(false);
        fetchRoster();
        fetchProjects();

        const unlisten = listen<string>('pipeline-updated', (event) => {
            if (event.payload === 'tasks') fetchTasks(false);
            if (event.payload === 'projects') fetchProjects();
        });

        return () => { unlisten.then(f => f()); };
    }, [orgId]);

    useEffect(() => {
        if (!pendingActionRef.current || loading) return;
        const action = pendingActionRef.current;
        pendingActionRef.current = null;

        if (action.openTaskId) {
            const task = tasks.find(t => t.id === action.openTaskId);
            if (task) {
                setSelectedTask(task);
                setEditTask(task);
            }
        }
        if (action.filterProjectId) {
            setProjectFilter(action.filterProjectId);
        }
    }, [tasks, loading]);

    const saveTasks = async (updatedTasks: Task[]) => {
        setTasks(updatedTasks);
        try {
            const payload = JSON.stringify({ schema_version: 1, tasks: updatedTasks });
            await invoke('write_tasks', { orgId, tasksJson: payload });
        } catch (err) {
            toast('Failed to save tasks', 'error');
        }
    };

    const isManagement = ['super_admin', 'devops_admin', 'pm', 'pa'].includes(user.role);

    const canSee = (task: Task) => {
        if (isManagement) return true;
        return task.created_by === user.id || task.assignee_id === user.id;
    };

    const canEditAll = (task: Task) => {
        return task.created_by === user.id || isManagement;
    };

    const canUpdateStatus = (task: Task) => {
        return canEditAll(task) || task.assignee_id === user.id;
    };

    // Unsaved-edit guard helper
    const hasUnsavedEdits = () => {
        if (!selectedTask || !editTask) return false;
        return JSON.stringify(selectedTask) !== JSON.stringify(editTask);
    };

    const confirmDiscardIfDirty = (): boolean => {
        if (!hasUnsavedEdits()) return true;
        return window.confirm('You have unsaved changes to this task. Discard them?');
    };

    const handleCreateTask = async () => {
        if (!newTask.title || !newTask.assignee_id) { toast('Title and Assignee are required', 'error'); return; }
        if (newTask.category === 'project' && !newTask.project_id) { toast('Please select a project for this Project Task', 'error'); return; }

        const task: Task = {
            id: `tsk-${Date.now()}`,
            title: newTask.title,
            description: '',
            category: newTask.category,
            status: 'todo',
            priority: newTask.priority,
            assignee_id: newTask.assignee_id,
            created_by: user.id,
            project_id: newTask.category === 'project' ? newTask.project_id : null,
            due_date: newTask.due_date ? new Date(newTask.due_date).toISOString() : null,
            completed_at: null,
            archived: false,
            blocked_reason: null,
            updated_at: new Date().toISOString()
        };

        const updated = [task, ...tasks];
        await saveTasks(updated);
        setIsCreateOpen(false);
        setNewTask({ title: '', category: 'office', priority: 'medium', assignee_id: '', due_date: '', project_id: '' });

        if (task.assignee_id !== user.id) {
            toast(`Task assigned to ${getUserName(task.assignee_id)}`, 'success');
        } else {
            toast('Personal task created', 'success');
        }
    };

    const handleSaveEdit = async () => {
        if (!editTask || !selectedTask) return;
        if (editTask.status === 'blocked' && !editTask.blocked_reason) {
            toast('Blocked reason is required', 'error');
            return;
        }

        let completed_at = editTask.completed_at;
        if (editTask.status === 'done' && selectedTask.status !== 'done') {
            completed_at = new Date().toISOString();
        } else if (editTask.status !== 'done' && selectedTask.status === 'done') {
            completed_at = null;
        }

        const blocked_reason = editTask.status === 'blocked' ? editTask.blocked_reason : null;

        const toSave: Task = { ...editTask, completed_at, blocked_reason, updated_at: new Date().toISOString() };
        const updated = tasks.map(t => t.id === editTask.id ? toSave : t);

        if (editTask.created_by !== editTask.assignee_id) {
            if (selectedTask.status !== editTask.status) {
                if (editTask.status === 'in_review') toast(`Submitted for review: ${editTask.title}`, 'info');
                if (editTask.status === 'blocked') toast(`Task blocked: ${editTask.title}`, 'error');
                if (editTask.status === 'done') toast(`Task approved: ${editTask.title}`, 'success');
            }
            if (selectedTask.due_date !== editTask.due_date) {
                toast(`Deadline updated for: ${editTask.title}`, 'info');
            }
        }

        await saveTasks(updated);
        setSelectedTask(null);
        setEditTask(null);
        toast('Task updated', 'success');
    };

    const handleDelete = async () => {
        if (!selectedTask || !canEditAll(selectedTask)) return;
        if (!window.confirm('Delete this task permanently?')) return;
        await saveTasks(tasks.filter(t => t.id !== selectedTask.id));
        setSelectedTask(null);
        setEditTask(null);
        toast('Task deleted', 'success');
    };

    // Bug fix: intercept drops to Blocked without reason
    const handleDragEnd = async (result: DropResult) => {
        if (!result.destination) return;
        if (result.destination.droppableId === result.source.droppableId) return;

        const task = tasks.find(t => t.id === result.draggableId);
        if (!task) return;

        if (!canUpdateStatus(task)) {
            toast('You do not have permission to move this task.', 'error');
            return;
        }

        const newStatus = result.destination.droppableId;

        // Intercept: moving to Blocked requires a reason (opens modal to prompt)
        if (newStatus === 'blocked' && !task.blocked_reason) {
            setSelectedTask(task);
            setEditTask({ ...task, status: 'blocked', blocked_reason: '' });
            toast('A blocked reason is required. Please fill it in.', 'info');
            return;
        }

        const completedAt = newStatus === 'done' ? new Date().toISOString() : null;

        const updated = tasks.map(t => t.id === task.id ? {
            ...t,
            status: newStatus,
            completed_at: completedAt,
            blocked_reason: newStatus === 'blocked' ? t.blocked_reason : null,
            updated_at: new Date().toISOString()
        } : t);

        await saveTasks(updated);
        toast(`Moved to ${newStatus.replace('_', ' ')}`, 'success');
    };

    const getUserName = (id: string) => {
        const u = roster.find(r => r.id === id);
        return u ? u.name : 'Unknown';
    };

    const getInitials = (id: string) => getUserName(id).charAt(0).toUpperCase();

    const getAvatarColor = (id: string) => {
        let hash = 0;
        for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
        return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
    };

    const getProjectName = (projectId: string | null) => {
        if (!projectId) return null;
        const p = projects.find(pr => pr.id === projectId);
        return p ? p.name : null;
    };

    const isToday = (dateStr: string | null) => {
        if (!dateStr) return false;
        return new Date(dateStr).toLocaleDateString() === new Date().toLocaleDateString();
    };

    const isOverdue = (dateStr: string | null) => {
        if (!dateStr) return false;
        const d = new Date(dateStr); d.setHours(0, 0, 0, 0);
        const today = new Date(); today.setHours(0, 0, 0, 0);
        return d < today;
    };

    const isThisWeek = (dateStr: string | null) => {
        if (!dateStr) return false;
        const d = new Date(dateStr);
        const now = new Date();
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        return d >= weekAgo && d <= now;
    };

    const ownerFilteredTasks = ownerFilter === 'mine'
        ? tasks.filter(t => t.assignee_id === user.id || t.created_by === user.id)
        : tasks;

    const visibleTasks = ownerFilteredTasks.filter(canSee);
    const filteredTasks = visibleTasks
        .filter(t => showArchived ? t.archived : (!t.archived && t.status !== 'done'))
        .filter(t => !projectFilter || t.project_id === projectFilter);

    const activeTasks = visibleTasks.filter(t => !t.archived && t.status !== 'done' && (!projectFilter || t.project_id === projectFilter));
    const dueToday = activeTasks.filter(t => isToday(t.due_date)).length;
    const overdue = activeTasks.filter(t => isOverdue(t.due_date)).length;
    const completedThisWeek = visibleTasks.filter(t => t.status === 'done' && isThisWeek(t.completed_at)).length;

    const last5Days = (() => {
        const days: Date[] = [];
        const today = new Date();
        for (let i = 4; i >= 0; i--) { const d = new Date(today); d.setDate(today.getDate() - i); days.push(d); }
        return days;
    })();

    const trendData = last5Days.map(day => {
        const count = visibleTasks.filter(t => {
            if (!t.completed_at) return false;
            return new Date(t.completed_at).toLocaleDateString() === day.toLocaleDateString();
        }).length;
        return { label: day.toLocaleDateString('en-ZA', { weekday: 'short' }), count };
    });
    const maxTrend = Math.max(...trendData.map(d => d.count), 1);

    const priorityData = ['high', 'medium', 'low'].map(p => ({ priority: p, count: activeTasks.filter(t => t.priority === p).length }));
    const maxPriority = Math.max(...priorityData.map(d => d.count), 1);

    const workload = Object.entries(activeTasks.reduce((acc, t) => {
        acc[t.assignee_id] = (acc[t.assignee_id] || 0) + 1;
        return acc;
    }, {} as Record<string, number>))
    .map(([id, count]) => ({ id, count, name: getUserName(id) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

    const getStatusBadge = (status: string) => {
        switch(status) {
            case 'todo': return <span className="badge">To Do</span>;
            case 'in_progress': return <span className="badge warning">In Progress</span>;
            case 'in_review': return <span className="badge success">In Review</span>;
            case 'blocked': return <span className="badge danger">Blocked</span>;
            case 'done': return <span className="badge success">Done</span>;
            default: return null;
        }
    };

    if (loading) return <div className="marker" style={{ padding: '48px' }}>Loading Tasks...</div>;

    const boardTasks = visibleTasks
        .filter(t => showArchived ? t.archived : !t.archived)
        .filter(t => !projectFilter || t.project_id === projectFilter);

    const tasksByStatus = KANBAN_COLUMNS.reduce((acc, col) => {
        acc[col.id] = boardTasks.filter(t => t.status === col.id);
        return acc;
    }, {} as Record<string, Task[]>);

    const emptyListMessage = projectFilter
        ? 'No tasks match this project filter.'
        : showArchived
            ? 'No archived tasks.'
            : (isManagement && ownerFilter === 'mine')
                ? 'No active tasks assigned to or created by you.'
                : 'No active tasks.';

    return (
        <div className="tasks-page">
            <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>Task Management</h1>
                    <p className="marker">Manage project deliverables and office operations.</p>
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <button className="icon-btn" onClick={() => fetchTasks(true)} disabled={isRefreshing} title="Refresh from cloud">
                        <RefreshCw size={16} className={isRefreshing ? 'spin' : ''} />
                    </button>
                    {isManagement && (
                        <div className="glass-panel" style={{ display: 'flex', padding: '4px', borderRadius: '8px' }}>
                            <button className="text-btn" onClick={() => setOwnerFilter('all')} style={{ padding: '6px 12px', fontSize: '12px', background: ownerFilter === 'all' ? 'var(--ubv-bg-elevated)' : 'transparent', borderRadius: '6px', color: ownerFilter === 'all' ? 'var(--ubv-text-main)' : 'var(--ubv-text-muted)' }}>All</button>
                            <button className="text-btn" onClick={() => setOwnerFilter('mine')} style={{ padding: '6px 12px', fontSize: '12px', background: ownerFilter === 'mine' ? 'var(--ubv-bg-elevated)' : 'transparent', borderRadius: '6px', color: ownerFilter === 'mine' ? 'var(--ubv-text-main)' : 'var(--ubv-text-muted)' }}>Mine</button>
                        </div>
                    )}
                    <button className={`outline-btn ${showArchived ? 'active' : ''}`} onClick={() => setShowArchived(!showArchived)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Archive size={16} /> {showArchived ? 'Show Active' : 'Show Archived'}
                    </button>
                    <div className="glass-panel" style={{ display: 'flex', padding: '4px', borderRadius: '8px' }}>
                        <button className={`icon-btn ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')} style={{ background: viewMode === 'list' ? 'var(--ubv-bg-elevated)' : 'transparent', padding: '6px 12px' }}><List size={16} /></button>
                        <button className={`icon-btn ${viewMode === 'board' ? 'active' : ''}`} onClick={() => setViewMode('board')} style={{ background: viewMode === 'board' ? 'var(--ubv-bg-elevated)' : 'transparent', padding: '6px 12px' }}><LayoutGrid size={16} /></button>
                    </div>
                    <button className="action-btn" onClick={() => setIsCreateOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Plus size={16} /> New Task
                    </button>
                </div>
            </div>

            {projectFilter && (
                <div style={{ marginBottom: '16px', padding: '10px 16px', background: 'rgba(235,111,101,0.08)', border: '1px solid var(--ubv-brand-gradient-start)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                        <Filter size={14} color="var(--ubv-brand-gradient-start)" />
                        <span>Filtered to project: <strong>{getProjectName(projectFilter) || 'Unknown'}</strong></span>
                    </div>
                    <button className="text-btn" onClick={() => setProjectFilter('')} style={{ fontSize: '12px' }}>Clear filter</button>
                </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-panel" style={{ padding: '20px' }}>
                    <span className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px' }}>Tasks Due Today</span>
                    <h2 style={{ fontSize: '28px', fontWeight: 600, marginTop: '8px' }}>{dueToday}</h2>
                </div>
                <div className="glass-panel" style={{ padding: '20px' }}>
                    <span className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px' }}>Overdue</span>
                    <h2 style={{ fontSize: '28px', fontWeight: 600, marginTop: '8px', color: overdue > 0 ? 'var(--ubv-danger)' : 'var(--ubv-text-main)' }}>{overdue}</h2>
                </div>
                <div className="glass-panel" style={{ padding: '20px' }}>
                    <span className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px' }}>Completed (This Week)</span>
                    <h2 style={{ fontSize: '28px', fontWeight: 600, marginTop: '8px', color: 'var(--ubv-success)' }}>{completedThisWeek}</h2>
                </div>
            </div>

            {isCreateOpen && (
                <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px', border: '1px solid var(--ubv-brand-gradient-start)' }}>
                    <h3 style={{ fontSize: '18px', marginBottom: '16px' }}>Create New Task</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                        <div className="form-group">
                            <label>Task Title</label>
                            <input type="text" className="form-input" value={newTask.title} onChange={e => setNewTask({ ...newTask, title: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label>Category</label>
                            <select className="form-input" value={newTask.category} onChange={e => setNewTask({ ...newTask, category: e.target.value, project_id: e.target.value === 'office' ? '' : newTask.project_id })}>
                                <option value="office">Office Task</option>
                                <option value="project">Project Task</option>
                            </select>
                        </div>
                        {newTask.category === 'project' && (
                            <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                                <label>Project</label>
                                <select className="form-input" value={newTask.project_id} onChange={e => setNewTask({ ...newTask, project_id: e.target.value })}>
                                    <option value="">Select a project...</option>
                                    {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                                {projects.length === 0 && <span className="marker" style={{ fontSize: '11px', color: 'var(--ubv-warning)', marginTop: '4px' }}>No projects yet. Create one from the Projects page first.</span>}
                            </div>
                        )}
                        <div className="form-group">
                            <label>Assign To</label>
                            <select className="form-input" value={newTask.assignee_id} onChange={e => setNewTask({ ...newTask, assignee_id: e.target.value })}>
                                <option value="">Select a user...</option>
                                {roster.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                            </select>
                        </div>
                        <div className="form-group">
                            <label>Due Date</label>
                            <input type="date" className="form-input" value={newTask.due_date} onChange={e => setNewTask({ ...newTask, due_date: e.target.value })} />
                        </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button className="outline-btn" onClick={() => setIsCreateOpen(false)}>Cancel</button>
                        <button className="action-btn" onClick={handleCreateTask}>Save Task</button>
                    </div>
                </div>
            )}

            {viewMode === 'list' && (
                <div className="glass-panel" style={{ overflow: 'hidden' }}>
                    <div className="task-list">
                        {filteredTasks.map(task => {
                            const projectName = getProjectName(task.project_id);
                            return (
                                <div key={task.id} className="task-item" style={{ cursor: 'pointer', opacity: task.status === 'done' ? 0.5 : 1 }} onClick={() => { setSelectedTask(task); setEditTask(task); }}>
                                    <div className="mini-avatar" style={{ background: getAvatarColor(task.assignee_id), width: '32px', height: '32px', fontSize: '13px' }}>{getInitials(task.assignee_id)}</div>
                                    <div className="task-content">
                                        <h4 style={{ textDecoration: task.status === 'done' ? 'line-through' : 'none', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            {task.title}
                                            {task.category === 'project' ? <Briefcase size={12} color="var(--ubv-brand-gradient-start)" /> : <AlertTriangle size={12} color="var(--ubv-warning)" />}
                                        </h4>
                                        <span className="marker">
                                            {getUserName(task.assignee_id)}
                                            {projectName && <span style={{ marginLeft: '8px', color: 'var(--ubv-brand-gradient-start)' }}>• {projectName}</span>}
                                            {task.due_date && ` | Due: ${new Date(task.due_date).toLocaleDateString()}`}
                                            {task.status === 'blocked' && <span style={{ color: 'var(--ubv-danger)', marginLeft: '8px', fontWeight: 600 }}>Blocked: {task.blocked_reason}</span>}
                                        </span>
                                    </div>
                                    <div className="task-meta" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        {getStatusBadge(task.status)}
                                        <span className={`badge ${task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'success'}`}>{task.priority}</span>
                                    </div>
                                </div>
                            );
                        })}
                        {filteredTasks.length === 0 && <div className="marker" style={{ padding: '24px', textAlign: 'center' }}>{emptyListMessage}</div>}
                    </div>
                </div>
            )}

            {viewMode === 'board' && (
                <>
                    {boardTasks.length === 0 && (
                        <div className="glass-panel" style={{ padding: '32px', textAlign: 'center', marginBottom: '16px' }}>
                            <div className="marker">{emptyListMessage}</div>
                        </div>
                    )}
                    <DragDropContext onDragEnd={handleDragEnd}>
                        <div className="kanban-board">
                            {KANBAN_COLUMNS.map(col => (
                                <Droppable droppableId={col.id} key={col.id}>
                                    {(provided, snapshot) => (
                                        <div className="kanban-column" ref={provided.innerRef} {...provided.droppableProps} style={{ background: snapshot.isDraggingOver ? 'rgba(235, 111, 101, 0.08)' : undefined, borderColor: snapshot.isDraggingOver ? 'var(--ubv-brand-gradient-start)' : undefined, transition: 'background 0.2s ease, border-color 0.2s ease' }}>
                                            <div className="kanban-header">{col.title}<span className="badge">{tasksByStatus[col.id]?.length || 0}</span></div>
                                            <div className="kanban-cards">
                                                {(tasksByStatus[col.id] || []).map((task, index) => {
                                                    const editable = canUpdateStatus(task);
                                                    const projectName = getProjectName(task.project_id);
                                                    return (
                                                        <Draggable draggableId={task.id} index={index} key={task.id} isDragDisabled={!editable}>
                                                            {(provided) => (
                                                                <div className="kanban-card" ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps} onClick={() => { setSelectedTask(task); setEditTask(task); }} style={{ ...provided.draggableProps.style, borderLeft: task.category === 'project' ? '3px solid var(--ubv-brand-gradient-start)' : '3px solid var(--ubv-warning)', cursor: editable ? 'grab' : 'not-allowed', opacity: editable ? 1 : 0.7, borderTop: isOverdue(task.due_date) ? '1px solid var(--ubv-danger)' : undefined }}>
                                                                    <h4>{task.title}</h4>
                                                                    <div className="marker" style={{ fontSize: '11px', marginBottom: '4px' }}>
                                                                        {getUserName(task.assignee_id)}
                                                                        {task.due_date && <span style={{ marginLeft: '8px', color: isOverdue(task.due_date) ? 'var(--ubv-danger)' : isToday(task.due_date) ? 'var(--ubv-warning)' : undefined }}>Due: {new Date(task.due_date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}</span>}
                                                                    </div>
                                                                    {projectName && <div style={{ fontSize: '10px', color: 'var(--ubv-brand-gradient-start)', marginBottom: '4px' }}>{projectName}</div>}
                                                                    {task.status === 'blocked' && task.blocked_reason && <div style={{ fontSize: '10px', color: 'var(--ubv-danger)', marginBottom: '8px', fontStyle: 'italic' }}>{task.blocked_reason}</div>}
                                                                    <div className="kanban-footer">
                                                                        <span className={`badge ${task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'success'}`}>{task.priority}</span>
                                                                        <div className="mini-avatar" style={{ background: getAvatarColor(task.assignee_id), width: '24px', height: '24px', fontSize: '11px' }}>{getInitials(task.assignee_id)}</div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </Draggable>
                                                    );
                                                })}
                                                {provided.placeholder}
                                                {(tasksByStatus[col.id] || []).length === 0 && !snapshot.isDraggingOver && <div className="marker" style={{ fontSize: '11px', textAlign: 'center', padding: '16px', opacity: 0.5 }}>No tasks</div>}
                                            </div>
                                        </div>
                                    )}
                                </Droppable>
                            ))}
                        </div>
                    </DragDropContext>
                </>
            )}

            {!showArchived && (
                <div className="analytics-section" style={{ marginTop: '32px' }}>
                    <div className="glass-panel analytics-card">
                        <h3>Task Completion Trend</h3>
                        <div className="bar-chart">
                            {trendData.map((day, i) => {
                                const height = day.count === 0 ? 5 : (day.count / maxTrend) * 100;
                                const isTodayBar = i === trendData.length - 1;
                                return (
                                    <div className="bar-group" key={i}>
                                        <div className="bar" style={{ height: `${height}%`, background: isTodayBar ? 'var(--ubv-brand-gradient)' : 'rgba(128, 128, 128, 0.3)' }}></div>
                                        <span className="bar-label">{day.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    <div className="glass-panel analytics-card">
                        <h3>Tasks by Priority</h3>
                        <div>
                            {priorityData.map((p, i) => {
                                const width = p.count === 0 ? 0 : (p.count / maxPriority) * 100;
                                const color = p.priority === 'high' ? 'var(--ubv-danger)' : p.priority === 'medium' ? 'var(--ubv-warning)' : 'var(--ubv-success)';
                                return (
                                    <div key={i}>
                                        <div className="priority-row">
                                            <span className="marker" style={{ fontWeight: 500, textTransform: 'capitalize' }}>{p.priority} Priority</span>
                                            <span className="marker">{p.count} tasks</span>
                                        </div>
                                        <div className="priority-bar-bg"><div className="priority-bar-fill" style={{ width: `${width}%`, background: color }}></div></div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    <div className="glass-panel analytics-card">
                        <h3>{isManagement && ownerFilter === 'all' ? 'Team Workload' : 'My Workload'}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '8px' }}>
                            {workload.length === 0 ? (
                                <div className="marker">No active tasks assigned.</div>
                            ) : (
                                workload.map(u => (
                                    <div className="flex-between" key={u.id}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <div className="mini-avatar" style={{ background: getAvatarColor(u.id), width: '32px', height: '32px', fontSize: '14px' }}>{u.name.charAt(0).toUpperCase()}</div>
                                            <span style={{ fontSize: '14px', fontWeight: 500 }}>{u.name}</span>
                                        </div>
                                        <span className={`badge ${u.count > 3 ? 'danger' : u.count > 1 ? 'warning' : 'success'}`}>{u.count} {u.count === 1 ? 'Task' : 'Tasks'}</span>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {selectedTask && editTask && (
                <div className="modal-overlay open" onClick={() => { if (confirmDiscardIfDirty()) { setSelectedTask(null); setEditTask(null); } }} style={{ zIndex: 99999 }}>
                    <div className="modal-content glass-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', width: '90vw' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">Task Details</h2>
                            <button className="modal-close" onClick={() => { if (confirmDiscardIfDirty()) { setSelectedTask(null); setEditTask(null); } }}><X size={20} /></button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
                            <div className="form-group">
                                <label>Task Title</label>
                                <input type="text" className="form-input" value={editTask.title} onChange={e => setEditTask({...editTask, title: e.target.value})} disabled={!canEditAll(editTask)} />
                            </div>

                            {editTask.project_id && (
                                <div className="form-group">
                                    <label>Project</label>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        <input type="text" className="form-input" value={getProjectName(editTask.project_id) || 'Unknown'} disabled style={{ flex: 1 }} />
                                        <button className="outline-btn" onClick={() => {
                                            if (!confirmDiscardIfDirty()) return;
                                            setSelectedTask(null);
                                            setEditTask(null);
                                            navigate('/projects', { state: { openProjectId: editTask.project_id } });
                                        }} style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                                            <ExternalLink size={14} /> View Project
                                        </button>
                                    </div>
                                </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                <div className="form-group">
                                    <label>Status</label>
                                    <select className="form-input" value={editTask.status} onChange={e => setEditTask({...editTask, status: e.target.value})} disabled={!canUpdateStatus(editTask)}>
                                        <option value="todo">To Do</option>
                                        <option value="in_progress">In Progress</option>
                                        <option value="in_review">In Review</option>
                                        <option value="blocked">Blocked</option>
                                        <option value="done">Done</option>
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label>Due Date</label>
                                    <input type="date" className="form-input" value={editTask.due_date ? editTask.due_date.slice(0, 10) : ''} onChange={e => setEditTask({...editTask, due_date: e.target.value ? new Date(e.target.value).toISOString() : null})} disabled={!canUpdateStatus(editTask)} />
                                </div>
                            </div>

                            {editTask.status === 'blocked' && (
                                <div className="form-group">
                                    <label style={{ color: 'var(--ubv-danger)' }}>Blocked Reason (Required)</label>
                                    <textarea className="form-input" rows={2} value={editTask.blocked_reason || ''} onChange={e => setEditTask({...editTask, blocked_reason: e.target.value})} disabled={!canUpdateStatus(editTask)} placeholder="e.g. Waiting on budget approval" />
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '24px', borderTop: '1px solid var(--ubv-border)', paddingTop: '16px' }}>
                            <div>
                                {canEditAll(selectedTask) && (
                                    <button className="outline-btn" onClick={handleDelete} style={{ color: 'var(--ubv-danger)', borderColor: 'var(--ubv-danger)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Trash2 size={16} /> Delete
                                    </button>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <button className="outline-btn" onClick={() => { if (confirmDiscardIfDirty()) { setSelectedTask(null); setEditTask(null); } }}>Cancel</button>
                                {canUpdateStatus(selectedTask) && (
                                    <button className="action-btn" onClick={handleSaveEdit} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Save size={16} /> Save Changes
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}