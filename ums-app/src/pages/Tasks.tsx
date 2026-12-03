// Path: ums-app/src/pages/Tasks.tsx
// Purpose: Live Task management with Maker-Checker workflow, modal details, and notifications.

import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext } from 'react-router-dom';
import { List, LayoutGrid, Plus, AlertTriangle, Briefcase, Archive, X, Save, Trash2 } from 'lucide-react';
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

export default function Tasks() {
    const { user } = useOutletContext<any>();
    const { toast } = useToast();
    const orgId = (user?.org || '').replace(/ /g, '_');

    const [tasks, setTasks] = useState<Task[]>([]);
    const [roster, setRoster] = useState<RosterUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'list' | 'board'>(() => {
        return (localStorage.getItem('ums-tasks-view') as 'list' | 'board') || 'list';
    });
    const [showArchived, setShowArchived] = useState(false);
    
    // Create Modal State
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newTask, setNewTask] = useState({ title: '', category: 'office', priority: 'medium', assignee_id: '', due_date: '' });

    // Detail Modal State
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [editTask, setEditTask] = useState<Task | null>(null);

    useEffect(() => {
        localStorage.setItem('ums-tasks-view', viewMode);
    }, [viewMode]);

    const fetchTasks = async () => {
        try {
            const raw = await invoke<string>('read_tasks', { orgId });
            const parsed = JSON.parse(raw);
            setTasks(parsed.tasks || []);
        } catch (err) {
            toast(`Failed to load tasks: ${err}`, 'error');
        } finally {
            setLoading(false);
        }
    };

    const fetchRoster = async () => {
        try {
            const raw = await invoke<string>('fetch_autentico_users');
            setRoster(JSON.parse(raw));
        } catch (err) {
            toast(`Failed to load users: ${err}`, 'error');
        }
    };

    useEffect(() => {
        fetchTasks();
        fetchRoster();
    }, [orgId]);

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

    const handleCreateTask = async () => {
        if (!newTask.title || !newTask.assignee_id) {
            toast('Title and Assignee are required', 'error');
            return;
        }

        const task: Task = {
            id: `tsk-${Date.now()}`,
            title: newTask.title,
            description: '',
            category: newTask.category,
            status: 'todo',
            priority: newTask.priority,
            assignee_id: newTask.assignee_id,
            created_by: user.id,
            due_date: newTask.due_date ? new Date(newTask.due_date).toISOString() : null,
            completed_at: null,
            archived: false,
            blocked_reason: null,
            updated_at: new Date().toISOString()
        };

        const updated = [task, ...tasks];
        await saveTasks(updated);
        setIsCreateOpen(false);
        setNewTask({ title: '', category: 'office', priority: 'medium', assignee_id: '', due_date: '' });
        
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

        const updated = tasks.map(t => t.id === editTask.id ? { ...editTask, updated_at: new Date().toISOString() } : t);
        
        // Notification Logic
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

    const getUserName = (id: string) => {
        const u = roster.find(r => r.id === id);
        return u ? u.name : 'Unknown';
    };

    // Filters
    const visibleTasks = tasks.filter(canSee);
    const filteredTasks = visibleTasks.filter(t => showArchived ? t.archived : (!t.archived && t.status !== 'done'));
    
    // Status Badge helper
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

    return (
        <div className="tasks-page">
            <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>Task Management</h1>
                    <p className="marker">Manage project deliverables and office operations.</p>
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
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
                            <select className="form-input" value={newTask.category} onChange={e => setNewTask({ ...newTask, category: e.target.value })}>
                                <option value="office">Office Task</option>
                                <option value="project">Project Task</option>
                            </select>
                        </div>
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
                        {filteredTasks.map(task => (
                            <div key={task.id} className="task-item" style={{ cursor: 'pointer', opacity: task.status === 'done' ? 0.5 : 1 }} onClick={() => { setSelectedTask(task); setEditTask(task); }}>
                                <div className="task-content">
                                    <h4 style={{ textDecoration: task.status === 'done' ? 'line-through' : 'none', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {task.title}
                                        {task.category === 'project' ? <Briefcase size={12} color="var(--ubv-brand-gradient-start)" /> : <AlertTriangle size={12} color="var(--ubv-warning)" />}
                                    </h4>
                                    <span className="marker">
                                        Assigned to: {getUserName(task.assignee_id)} {task.due_date && `| Due: ${new Date(task.due_date).toLocaleDateString()}`}
                                        {task.status === 'blocked' && <span style={{ color: 'var(--ubv-danger)', marginLeft: '8px', fontWeight: 600 }}>Blocked: {task.blocked_reason}</span>}
                                    </span>
                                </div>
                                <div className="task-meta" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    {getStatusBadge(task.status)}
                                    <span className={`badge ${task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'success'}`}>{task.priority}</span>
                                </div>
                            </div>
                        ))}
                        {filteredTasks.length === 0 && (
                            <div className="marker" style={{ padding: '24px', textAlign: 'center' }}>No tasks found.</div>
                        )}
                    </div>
                </div>
            )}

            {selectedTask && editTask && (
                <div className="modal-overlay open" onClick={() => { setSelectedTask(null); setEditTask(null); }} style={{ zIndex: 99999 }}>
                    <div className="modal-content glass-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', width: '90vw' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">Task Details</h2>
                            <button className="modal-close" onClick={() => { setSelectedTask(null); setEditTask(null); }}><X size={20} /></button>
                        </div>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
                            <div className="form-group">
                                <label>Task Title</label>
                                <input type="text" className="form-input" value={editTask.title} onChange={e => setEditTask({...editTask, title: e.target.value})} disabled={!canEditAll(editTask)} />
                            </div>
                            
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
                                <button className="outline-btn" onClick={() => { setSelectedTask(null); setEditTask(null); }}>Cancel</button>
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