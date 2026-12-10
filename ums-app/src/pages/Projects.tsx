// Path: ums-app/src/pages/Projects.tsx
// Purpose: Live Projects Kanban with cross-module navigation, search, filter, sort, inline task creation, CSV import.

import { useEffect, useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext, useLocation, useNavigate } from 'react-router-dom';
import { listen } from '@tauri-apps/api/event';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { Plus, Archive, X, Save, Trash2, RefreshCw, Building2, Search, CheckSquare, AlertTriangle, Clock, ExternalLink, Upload, Download } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface Project {
    id: string;
    name: string;
    description: string;
    status: string;
    priority: string;
    client_name: string;
    project_manager_id: string;
    start_date: string | null;
    target_end_date: string | null;
    created_by: string;
    created_at: string;
    updated_at: string;
    archived: boolean;
}

interface RosterUser { id: string; name: string; role: string; }

interface Task {
    id: string; title: string; description: string; category: string; status: string; priority: string;
    assignee_id: string; created_by: string; project_id: string | null; due_date: string | null;
    completed_at: string | null; archived: boolean; blocked_reason: string | null; updated_at: string;
}

interface ParsedRow {
    lineNumber: number;
    name?: string;
    description?: string;
    client_name?: string;
    priority?: string;
    status?: string;
    project_manager_name?: string;
    project_manager_id?: string;
    project_manager_display?: string;
    start_date?: string;
    target_end_date?: string;
    extras?: Record<string, string>;
    valid: boolean;
    warning?: string;
    error?: string;
}

const AVATAR_COLORS = ['#EB6F65', '#4a3b6b', '#2BB673', '#F5AB82', '#6ee7a0', '#9B59B6', '#4B9CD3', '#D4A017'];
const KANBAN_COLUMNS = [
    { id: 'todo', title: 'To Do' },
    { id: 'in_progress', title: 'In Progress' },
    { id: 'review', title: 'Review' },
    { id: 'done', title: 'Done' },
];

type FilterKey = 'all' | 'active' | 'high' | 'overdue';
type SortKey = 'newest' | 'priority' | 'due' | 'name';

function parseDelimitedLine(line: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === delimiter && !inQuotes) {
            result.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current);
    return result.map(s => s.trim());
}

export default function Projects() {
    const { user } = useOutletContext<any>();
    const { toast } = useToast();
    const location = useLocation();
    const navigate = useNavigate();
    const orgId = (user?.org || '').replace(/ /g, '_');

    const [projects, setProjects] = useState<Project[]>([]);
    const [roster, setRoster] = useState<RosterUser[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [showArchived, setShowArchived] = useState(false);

    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
    const [sortBy, setSortBy] = useState<SortKey>('newest');

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [newProject, setNewProject] = useState({ name: '', description: '', client_name: '', priority: 'medium', project_manager_id: '', start_date: '', target_end_date: '' });

    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [editProject, setEditProject] = useState<Project | null>(null);
    const [quickTask, setQuickTask] = useState({ title: '', assignee_id: '', due_date: '' });
    const [addingTask, setAddingTask] = useState(false);

    const [isImportOpen, setIsImportOpen] = useState(false);
    const [importRows, setImportRows] = useState<ParsedRow[]>([]);
    const [includeExtras, setIncludeExtras] = useState(true);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const pendingOpenRef = useRef<string | null>(null);

    useEffect(() => {
        const state = location.state as any;
        if (state?.openProjectId) {
            pendingOpenRef.current = state.openProjectId;
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location.state, navigate]);

    const fetchProjects = async (force = false) => {
        if (force) setIsRefreshing(true);
        try {
            const raw = await invoke<string>('read_projects', { orgId, forceRefresh: force });
            setProjects(JSON.parse(raw).projects || []);
        } catch (err) {
            toast(`Failed to load projects: ${err}`, 'error');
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
            console.warn('Roster unavailable:', err);
        }
    };

    const fetchTasks = async () => {
        try {
            const raw = await invoke<string>('read_tasks', { orgId, forceRefresh: false });
            setTasks(JSON.parse(raw).tasks || []);
        } catch (err) {
            console.error('Failed to load tasks', err);
        }
    };

    useEffect(() => {
        fetchProjects(false);
        fetchRoster();
        fetchTasks();
        const unlisten = listen<string>('pipeline-updated', (event) => {
            if (event.payload === 'projects') fetchProjects(false);
            if (event.payload === 'tasks') fetchTasks();
        });
        return () => { unlisten.then(f => f()); };
    }, [orgId]);

    useEffect(() => {
        if (!pendingOpenRef.current || loading || projects.length === 0) return;
        const id = pendingOpenRef.current;
        pendingOpenRef.current = null;
        const project = projects.find(p => p.id === id);
        if (project) { setSelectedProject(project); setEditProject(project); }
    }, [projects, loading]);

    const saveProjects = async (updatedProjects: Project[]) => {
        setProjects(updatedProjects);
        try {
            const payload = JSON.stringify({ schema_version: 1, projects: updatedProjects });
            await invoke('write_projects', { orgId, projectsJson: payload });
        } catch (err) {
            toast('Failed to save projects', 'error');
        }
    };

    const saveTasks = async (updatedTasks: Task[]) => {
        setTasks(updatedTasks);
        try {
            const payload = JSON.stringify({ schema_version: 1, tasks: updatedTasks });
            await invoke('write_tasks', { orgId, tasksJson: payload });
        } catch (err) {
            toast('Failed to save task', 'error');
        }
    };

    const canWrite = ['super_admin', 'devops_admin', 'pm', 'pa'].includes(user.role);
    const canImport = ['super_admin', 'devops_admin', 'pm'].includes(user.role);
    const canEditProject = (project: Project) => project.created_by === user.id || ['super_admin', 'devops_admin', 'pm'].includes(user.role);
    const canDragProject = (_project: Project) => canWrite;

    const hasUnsavedEdits = () => {
        if (!selectedProject || !editProject) return false;
        return JSON.stringify(selectedProject) !== JSON.stringify(editProject);
    };

    const confirmDiscardIfDirty = (): boolean => {
        if (!hasUnsavedEdits()) return true;
        return window.confirm('You have unsaved changes to this project. Discard them?');
    };

    const handleCreateProject = async () => {
        if (!newProject.name) { toast('Project name is required', 'error'); return; }
        if (!newProject.project_manager_id) { toast('Project manager is required', 'error'); return; }
        const now = new Date().toISOString();
        const project: Project = {
            id: `prj-${Date.now()}`, name: newProject.name, description: newProject.description,
            status: 'todo', priority: newProject.priority, client_name: newProject.client_name,
            project_manager_id: newProject.project_manager_id,
            start_date: newProject.start_date || null, target_end_date: newProject.target_end_date || null,
            created_by: user.id, created_at: now, updated_at: now, archived: false,
        };
        await saveProjects([project, ...projects]);
        setIsCreateOpen(false);
        setNewProject({ name: '', description: '', client_name: '', priority: 'medium', project_manager_id: '', start_date: '', target_end_date: '' });
        toast('Project created', 'success');
    };

    const handleSaveEdit = async () => {
        if (!editProject) return;
        const updated = projects.map(p => p.id === editProject.id ? { ...editProject, updated_at: new Date().toISOString() } : p);
        await saveProjects(updated);
        setSelectedProject(null);
        setEditProject(null);
        toast('Project updated', 'success');
    };

    const handleDelete = async () => {
        if (!selectedProject || !canEditProject(selectedProject)) return;
        const linkedTaskCount = tasks.filter(t => t.project_id === selectedProject.id).length;
        const confirmMsg = linkedTaskCount > 0
            ? `Delete "${selectedProject.name}" permanently?\n\n${linkedTaskCount} linked task(s) will be unlinked (not deleted).`
            : `Delete "${selectedProject.name}" permanently?`;
        if (!window.confirm(confirmMsg)) return;

        if (linkedTaskCount > 0) {
            const now = new Date().toISOString();
            const updatedTasks = tasks.map(t =>
                t.project_id === selectedProject.id
                    ? { ...t, project_id: null, updated_at: now }
                    : t
            );
            await saveTasks(updatedTasks);
        }

        await saveProjects(projects.filter(p => p.id !== selectedProject.id));
        setSelectedProject(null);
        setEditProject(null);
        toast(`Project deleted${linkedTaskCount > 0 ? `, ${linkedTaskCount} task(s) unlinked` : ''}`, 'success');
    };

    const handleArchiveToggle = async () => {
        if (!selectedProject || !canEditProject(selectedProject)) return;
        const updated = projects.map(p => p.id === selectedProject.id ? { ...p, archived: !p.archived, updated_at: new Date().toISOString() } : p);
        await saveProjects(updated);
        setSelectedProject(null);
        setEditProject(null);
        toast(selectedProject.archived ? 'Project unarchived' : 'Project archived', 'success');
    };

    const handleDragEnd = async (result: DropResult) => {
        if (!result.destination || result.destination.droppableId === result.source.droppableId) return;
        const project = projects.find(p => p.id === result.draggableId);
        if (!project) return;
        if (!canDragProject(project)) { toast('You do not have permission to move this project.', 'error'); return; }
        const newStatus = result.destination.droppableId;
        const updated = projects.map(p => p.id === project.id ? { ...p, status: newStatus, updated_at: new Date().toISOString() } : p);
        await saveProjects(updated);
        toast(`Moved to ${newStatus.replace('_', ' ')}`, 'success');
    };

    const handleQuickAddTask = async () => {
        if (!editProject) return;
        if (!quickTask.title || !quickTask.assignee_id) { toast('Task title and assignee are required', 'error'); return; }
        setAddingTask(true);
        try {
            const newTask: Task = {
                id: `tsk-${Date.now()}`, title: quickTask.title, description: '', category: 'project',
                status: 'todo', priority: 'medium', assignee_id: quickTask.assignee_id, created_by: user.id,
                project_id: editProject.id, due_date: quickTask.due_date ? new Date(quickTask.due_date).toISOString() : null,
                completed_at: null, archived: false, blocked_reason: null, updated_at: new Date().toISOString(),
            };
            await saveTasks([newTask, ...tasks]);
            setQuickTask({ title: '', assignee_id: '', due_date: '' });
            toast('Task added to project', 'success');
        } finally {
            setAddingTask(false);
        }
    };

    // --- Import handlers ---

    const downloadTemplate = () => {
        const csv = [
            'name,description,client_name,priority,status,project_manager_name,start_date,target_end_date',
            'North Shaft Expansion,Phase 2 of shaft expansion,Anglo American,high,in_progress,Petro Malamule,2024-01-15,2025-06-30',
            'Slurry Plant Upgrade,,VSC Mining,medium,todo,Palesa Mokoena,2024-03-01,2024-12-31',
        ].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ums-projects-template.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const parseImportFile = (text: string): ParsedRow[] => {
        const cleanText = text.replace(/^\uFEFF/, '');
        const lines = cleanText.split(/\r?\n/).filter(l => l.trim().length > 0);
        if (lines.length < 2) return [];

        const headerLine = lines[0];
        const counts = { ',': 0, '|': 0, '\t': 0 };
        for (const ch of headerLine) {
            if (ch === ',') counts[',']++;
            else if (ch === '|') counts['|']++;
            else if (ch === '\t') counts['\t']++;
        }
        const delimiter = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || ',') as string;

        const header = parseDelimitedLine(headerLine, delimiter).map(h => h.toLowerCase().trim());

        // Column alias resolver — first match wins
        const col = (...aliases: string[]) => {
            for (const a of aliases) {
                const i = header.indexOf(a.toLowerCase());
                if (i !== -1) return i;
            }
            return -1;
        };

        const idx = {
            name: col('name', 'project_name', 'title', 'project', 'tender_name'),
            description: col('description', 'desc', 'notes', 'summary'),
            client_name: col('client_name', 'client', 'customer', 'company'),
            priority: col('priority', 'importance'),
            status: col('status', 'stage', 'state'),
            project_manager_name: col('project_manager_name', 'project_manager', 'pm', 'pm_name', 'manager', 'owner', 'assigned_to'),
            project_manager_id: col('project_manager_id', 'pm_id', 'manager_id'),
            start_date: col('start_date', 'start', 'began'),
            target_end_date: col('target_end_date', 'due_date', 'end_date', 'deadline', 'submission_date', 'date_submitted'),
        };

        // Extra columns to fold into description
        const extraCols: Record<string, number> = {
            tracker_no: col('tracker_no', 'tracker', 'tracker_number'),
            reference: col('reference', 'ref', 'tender_no', 'tender_ref', 'tender_reference'),
            type: col('type', 'tender_type', 'category', 'kind'),
            date_submitted: col('date_submitted', 'submitted_date', 'submitted', 'submit_date'),
        };

        if (idx.name === -1) {
            toast('Import failed: file must have a "name" / "project_name" / "title" column', 'error');
            return [];
        }

        const get = (parts: string[], i: number) => i >= 0 ? (parts[i] || '').trim() : '';

        const parsed: ParsedRow[] = [];
        for (let i = 1; i < lines.length; i++) {
            const parts = parseDelimitedLine(lines[i], delimiter);
            const name = get(parts, idx.name);
            if (!name) continue;

            const pmNameRaw = get(parts, idx.project_manager_name);
            const pmIdRaw = get(parts, idx.project_manager_id);

            let resolvedId = pmIdRaw;
            let pmDisplay = pmIdRaw;
            let warning: string | undefined;

            if (!resolvedId && pmNameRaw) {
                const match = roster.find(r => r.name.toLowerCase() === pmNameRaw.toLowerCase());
                if (match) {
                    resolvedId = match.id;
                    pmDisplay = match.name;
                } else {
                    pmDisplay = `${pmNameRaw} (not found)`;
                    warning = `PM not found`;
                }
            } else if (resolvedId) {
                const match = roster.find(r => r.id === resolvedId);
                pmDisplay = match ? match.name : resolvedId;
            }

            const rawPriority = get(parts, idx.priority).toLowerCase() || 'medium';
            const priority = ['low', 'medium', 'high'].includes(rawPriority) ? rawPriority : 'medium';

            const rawStatus = get(parts, idx.status).toLowerCase().replace(/\s+/g, '_') || 'todo';
            const status = ['todo', 'in_progress', 'review', 'done'].includes(rawStatus) ? rawStatus : 'todo';

            const start = get(parts, idx.start_date);
            const end = get(parts, idx.target_end_date);
            const startValid = start === '' || /^\d{4}-\d{2}-\d{2}$/.test(start);
            const endValid = end === '' || /^\d{4}-\d{2}-\d{2}$/.test(end);

            let error: string | undefined;
            if (!startValid) error = 'Bad start date';
            if (!endValid) error = 'Bad end date';

            // Capture extras for folding into description
            const extras: Record<string, string> = {};
            for (const [key, colIdx] of Object.entries(extraCols)) {
                const val = get(parts, colIdx);
                if (val) extras[key] = val;
            }

            parsed.push({
                lineNumber: i + 1,
                name,
                description: get(parts, idx.description),
                client_name: get(parts, idx.client_name),
                priority,
                status,
                project_manager_id: resolvedId || undefined,
                project_manager_display: pmDisplay || undefined,
                start_date: start || undefined,
                target_end_date: end || undefined,
                extras: Object.keys(extras).length > 0 ? extras : undefined,
                valid: !error,
                warning,
                error,
            });
        }

        return parsed;
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const rows = parseImportFile(text);
            if (rows.length === 0) {
                toast('No valid rows found in the file', 'error');
                return;
            }
            setImportRows(rows);
        } catch (err) {
            toast(`Failed to read file: ${err}`, 'error');
        }
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleImportConfirm = async () => {
        const validRows = importRows.filter(r => r.valid);
        if (validRows.length === 0) return;

        const now = new Date().toISOString();
        const existingNames = new Set(projects.map(p => p.name.toLowerCase()));

        const imported: Project[] = [];
        let skipped = 0;
        for (let i = 0; i < validRows.length; i++) {
            const row = validRows[i];
            const nameLower = (row.name || '').toLowerCase();
            if (existingNames.has(nameLower)) { skipped++; continue; }
            existingNames.add(nameLower);

            // Fold extras into description if enabled
            let description = row.description || '';
            if (includeExtras && row.extras) {
                const metaLines: string[] = [];
                if (row.extras.tracker_no) metaLines.push(`Tracker #: ${row.extras.tracker_no}`);
                if (row.extras.reference) metaLines.push(`Ref: ${row.extras.reference}`);
                if (row.extras.type) metaLines.push(`Type: ${row.extras.type}`);
                if (row.extras.date_submitted) metaLines.push(`Submitted: ${row.extras.date_submitted}`);
                if (metaLines.length > 0) {
                    const block = `[Imported metadata]\n${metaLines.join('\n')}`;
                    description = description ? `${description}\n\n${block}` : block;
                }
            }

            imported.push({
                id: `prj-${Date.now()}-${i}`,
                name: row.name!,
                description,
                status: row.status || 'todo',
                priority: row.priority || 'medium',
                client_name: row.client_name || '',
                project_manager_id: row.project_manager_id || '',
                start_date: row.start_date || null,
                target_end_date: row.target_end_date || null,
                created_by: user.id,
                created_at: now,
                updated_at: now,
                archived: false,
            });
        }

        if (imported.length === 0) {
            toast(`All ${validRows.length} project(s) already exist — nothing imported`, 'info');
            setIsImportOpen(false);
            setImportRows([]);
            return;
        }

        await saveProjects([...imported, ...projects]);
        setIsImportOpen(false);
        setImportRows([]);

        const msg = skipped > 0
            ? `Imported ${imported.length} project(s). Skipped ${skipped} duplicate(s).`
            : `Imported ${imported.length} project(s).`;
        toast(msg, 'success');
    };

    const getUserName = (id: string) => { const u = roster.find(r => r.id === id); return u ? u.name : 'Unknown'; };
    const getInitials = (id: string) => getUserName(id).charAt(0).toUpperCase();
    const getAvatarColor = (id: string) => { let hash = 0; for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash); return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]; };
    const getLinkedTasks = (projectId: string) => tasks.filter(t => t.project_id === projectId && !t.archived);
    const getProjectProgress = (projectId: string) => {
        const linked = getLinkedTasks(projectId);
        if (linked.length === 0) return null;
        const done = linked.filter(t => t.status === 'done').length;
        return { done, total: linked.length, percent: Math.round((done / linked.length) * 100) };
    };
    const isOverdue = (dateStr: string | null) => {
        if (!dateStr) return false;
        const d = new Date(dateStr); d.setHours(0, 0, 0, 0);
        const today = new Date(); today.setHours(0, 0, 0, 0);
        return d < today;
    };
    const isSoon = (dateStr: string | null) => {
        if (!dateStr) return false;
        const d = new Date(dateStr);
        const days = (d.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24);
        return days >= 0 && days <= 3;
    };

    const visibleProjects = projects.filter(p => showArchived ? p.archived : !p.archived);
    const filteredProjects = visibleProjects
        .filter(p => {
            if (searchQuery) {
                const q = searchQuery.toLowerCase();
                if (!p.name.toLowerCase().includes(q) && !p.client_name.toLowerCase().includes(q)) return false;
            }
            if (activeFilter === 'active') return p.status !== 'done';
            if (activeFilter === 'high') return p.priority === 'high';
            if (activeFilter === 'overdue') return isOverdue(p.target_end_date) && p.status !== 'done';
            return true;
        })
        .sort((a, b) => {
            if (sortBy === 'priority') { const order: Record<string, number> = { high: 0, medium: 1, low: 2 }; return (order[a.priority] ?? 1) - (order[b.priority] ?? 1); }
            if (sortBy === 'due') {
                if (!a.target_end_date) return 1;
                if (!b.target_end_date) return -1;
                return new Date(a.target_end_date).getTime() - new Date(b.target_end_date).getTime();
            }
            if (sortBy === 'name') return a.name.localeCompare(b.name);
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

    const projectsByStatus = KANBAN_COLUMNS.reduce((acc, col) => {
        acc[col.id] = filteredProjects.filter(p => p.status === col.id);
        return acc;
    }, {} as Record<string, Project[]>);

    const getStatusBadge = (status: string) => {
        switch(status) {
            case 'todo': return <span className="badge">To Do</span>;
            case 'in_progress': return <span className="badge warning">In Progress</span>;
            case 'review': return <span className="badge success">Review</span>;
            case 'done': return <span className="badge success">Done</span>;
            case 'blocked': return <span className="badge danger">Blocked</span>;
            default: return <span className="badge">{status}</span>;
        }
    };

    if (loading) return <div className="marker" style={{ padding: '48px' }}>Loading Projects...</div>;

    const validCount = importRows.filter(r => r.valid).length;
    const warnCount = importRows.filter(r => r.valid && r.warning).length;
    const invalidCount = importRows.filter(r => !r.valid).length;
    const extrasInFile = importRows.some(r => r.extras && Object.keys(r.extras).length > 0);

    return (
        <div className="projects-page">
            <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>Project Workflows</h1>
                    <p className="marker">Manage active pipelines, milestones, and deliverables.</p>
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <button className="icon-btn" onClick={() => fetchProjects(true)} disabled={isRefreshing} title="Refresh from cloud">
                        <RefreshCw size={16} className={isRefreshing ? 'spin' : ''} />
                    </button>
                    <button className={`outline-btn ${showArchived ? 'active' : ''}`} onClick={() => setShowArchived(!showArchived)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Archive size={16} /> {showArchived ? 'Show Active' : 'Show Archived'}
                    </button>
                    {canImport && (
                        <button className="outline-btn" onClick={() => setIsImportOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Upload size={16} /> Import
                        </button>
                    )}
                    {canWrite && <button className="action-btn" onClick={() => setIsCreateOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Plus size={16} /> New Project</button>}
                </div>
            </div>

            <div className="glass-panel" style={{ padding: '12px 16px', marginBottom: '24px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div className="search-bar" style={{ flex: 1, minWidth: '200px', maxWidth: '400px', height: '36px' }}>
                    <Search size={14} color="var(--ubv-text-muted)" style={{ marginRight: '8px', flexShrink: 0 }} />
                    <input type="text" placeholder="Search projects or clients..." className="search-input" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: '4px', background: 'rgba(128,128,128,0.1)', padding: '4px', borderRadius: '8px' }}>
                    {(['all', 'active', 'high', 'overdue'] as FilterKey[]).map(f => (
                        <button key={f} onClick={() => setActiveFilter(f)} className={`text-btn ${activeFilter === f ? 'active' : ''}`} style={{ padding: '6px 12px', borderRadius: '6px', fontSize: '12px', background: activeFilter === f ? 'var(--ubv-bg-elevated)' : 'transparent', color: activeFilter === f ? 'var(--ubv-text-main)' : 'var(--ubv-text-muted)', textDecoration: 'none' }}>
                            {f === 'all' ? 'All' : f === 'active' ? 'Active' : f === 'high' ? 'High Priority' : 'Overdue'}
                        </button>
                    ))}
                </div>
                <select className="form-input" value={sortBy} onChange={e => setSortBy(e.target.value as SortKey)} style={{ width: 'auto', padding: '8px 32px 8px 12px', fontSize: '12px', minWidth: '140px' }}>
                    <option value="newest">Sort: Newest</option>
                    <option value="priority">Sort: Priority</option>
                    <option value="due">Sort: Due Date</option>
                    <option value="name">Sort: Name</option>
                </select>
            </div>

            {isCreateOpen && (
                <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px', border: '1px solid var(--ubv-brand-gradient-start)' }}>
                    <h3 style={{ fontSize: '18px', marginBottom: '16px' }}>Create New Project</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                        <div className="form-group"><label>Project Name</label><input type="text" className="form-input" value={newProject.name} onChange={e => setNewProject({ ...newProject, name: e.target.value })} placeholder="e.g. North Shaft Expansion" /></div>
                        <div className="form-group"><label>Client</label><input type="text" className="form-input" value={newProject.client_name} onChange={e => setNewProject({ ...newProject, client_name: e.target.value })} placeholder="e.g. Anglo American Platinum" /></div>
                        <div className="form-group"><label>Priority</label><select className="form-input" value={newProject.priority} onChange={e => setNewProject({ ...newProject, priority: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
                        <div className="form-group"><label>Project Manager</label><select className="form-input" value={newProject.project_manager_id} onChange={e => setNewProject({ ...newProject, project_manager_id: e.target.value })}><option value="">Select a user...</option>{roster.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select></div>
                        <div className="form-group"><label>Start Date</label><input type="date" className="form-input" value={newProject.start_date} onChange={e => setNewProject({ ...newProject, start_date: e.target.value })} /></div>
                        <div className="form-group"><label>Target End Date</label><input type="date" className="form-input" value={newProject.target_end_date} onChange={e => setNewProject({ ...newProject, target_end_date: e.target.value })} /></div>
                        <div className="form-group" style={{ gridColumn: '1 / -1' }}><label>Description</label><textarea className="form-input" rows={2} value={newProject.description} onChange={e => setNewProject({ ...newProject, description: e.target.value })} /></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button className="outline-btn" onClick={() => setIsCreateOpen(false)}>Cancel</button>
                        <button className="action-btn" onClick={handleCreateProject}>Create Project</button>
                    </div>
                </div>
            )}

            <DragDropContext onDragEnd={handleDragEnd}>
                <div className="kanban-board">
                    {KANBAN_COLUMNS.map(col => (
                        <Droppable droppableId={col.id} key={col.id}>
                            {(provided, snapshot) => (
                                <div className="kanban-column" ref={provided.innerRef} {...provided.droppableProps} style={{ background: snapshot.isDraggingOver ? 'rgba(235, 111, 101, 0.08)' : undefined, borderColor: snapshot.isDraggingOver ? 'var(--ubv-brand-gradient-start)' : undefined, transition: 'background 0.2s ease, border-color 0.2s ease' }}>
                                    <div className="kanban-header">{col.title}<span className="badge">{projectsByStatus[col.id]?.length || 0}</span></div>
                                    <div className="kanban-cards">
                                        {(projectsByStatus[col.id] || []).map((project, index) => {
                                            const editable = canDragProject(project);
                                            const progress = getProjectProgress(project.id);
                                            const overdue = isOverdue(project.target_end_date);
                                            const soon = isSoon(project.target_end_date);
                                            return (
                                                <Draggable draggableId={project.id} index={index} key={project.id} isDragDisabled={!editable}>
                                                    {(provided) => (
                                                        <div className="kanban-card" ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps} onClick={() => { setSelectedProject(project); setEditProject(project); }} style={{ ...provided.draggableProps.style, borderLeft: project.priority === 'high' ? '3px solid var(--ubv-danger)' : project.priority === 'medium' ? '3px solid var(--ubv-warning)' : '3px solid var(--ubv-border)', cursor: editable ? 'grab' : 'not-allowed', opacity: project.status === 'done' ? 0.6 : editable ? 1 : 0.8, borderTop: overdue ? '1px solid var(--ubv-danger)' : undefined }}>
                                                            <h4 style={{ textDecoration: project.status === 'done' ? 'line-through' : 'none' }}>{project.name}</h4>
                                                            {project.client_name && <div className="marker" style={{ fontSize: '11px', marginTop: '6px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}><Building2 size={10} /> {project.client_name}</div>}
                                                            {progress && <div style={{ marginBottom: '8px' }}><div className="progress-bar" style={{ marginBottom: '4px' }}><div className="progress-fill" style={{ width: `${progress.percent}%` }}></div></div><span className="marker" style={{ fontSize: '10px' }}>{progress.done}/{progress.total} tasks ({progress.percent}%)</span></div>}
                                                            <div className="kanban-footer">
                                                                <span className={`badge ${project.priority === 'high' ? 'danger' : project.priority === 'medium' ? 'warning' : 'success'}`}>{project.priority}</span>
                                                                <div className="mini-avatar" style={{ background: getAvatarColor(project.project_manager_id), width: '24px', height: '24px', fontSize: '11px' }}>{getInitials(project.project_manager_id)}</div>
                                                            </div>
                                                            {project.target_end_date && <div className="marker" style={{ fontSize: '10px', marginTop: '8px', color: overdue ? 'var(--ubv-danger)' : soon ? 'var(--ubv-warning)' : undefined }}>{overdue ? 'Overdue: ' : 'Due: '}{new Date(project.target_end_date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' })}</div>}
                                                        </div>
                                                    )}
                                                </Draggable>
                                            );
                                        })}
                                        {provided.placeholder}
                                        {(projectsByStatus[col.id] || []).length === 0 && !snapshot.isDraggingOver && <div className="marker" style={{ fontSize: '11px', textAlign: 'center', padding: '16px', opacity: 0.5 }}>No projects</div>}
                                    </div>
                                </div>
                            )}
                        </Droppable>
                    ))}
                </div>
            </DragDropContext>

            {selectedProject && editProject && (
                <div className="modal-overlay open" onClick={() => { if (confirmDiscardIfDirty()) { setSelectedProject(null); setEditProject(null); } }} style={{ zIndex: 99999 }}>
                    <div className="modal-content glass-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '800px', width: '90vw' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">Project Details</h2>
                            <button className="modal-close" onClick={() => { if (confirmDiscardIfDirty()) { setSelectedProject(null); setEditProject(null); } }}><X size={20} /></button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px', maxHeight: '65vh', overflowY: 'auto' }}>
                            <div className="form-group"><label>Project Name</label><input type="text" className="form-input" value={editProject.name} onChange={e => setEditProject({ ...editProject, name: e.target.value })} disabled={!canEditProject(editProject)} /></div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                <div className="form-group"><label>Client</label><input type="text" className="form-input" value={editProject.client_name} onChange={e => setEditProject({ ...editProject, client_name: e.target.value })} disabled={!canEditProject(editProject)} /></div>
                                <div className="form-group"><label>Project Manager</label><select className="form-input" value={editProject.project_manager_id} onChange={e => setEditProject({ ...editProject, project_manager_id: e.target.value })} disabled={!canEditProject(editProject)}>{roster.map(u => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select></div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                                <div className="form-group"><label>Status</label><select className="form-input" value={editProject.status} onChange={e => setEditProject({ ...editProject, status: e.target.value })} disabled={!canDragProject(editProject)}><option value="todo">To Do</option><option value="in_progress">In Progress</option><option value="review">Review</option><option value="done">Done</option></select></div>
                                <div className="form-group"><label>Priority</label><select className="form-input" value={editProject.priority} onChange={e => setEditProject({ ...editProject, priority: e.target.value })} disabled={!canEditProject(editProject)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
                                <div className="form-group"><label>Target End Date</label><input type="date" className="form-input" value={editProject.target_end_date ? editProject.target_end_date.slice(0, 10) : ''} onChange={e => setEditProject({ ...editProject, target_end_date: e.target.value || null })} disabled={!canEditProject(editProject)} /></div>
                            </div>

                            <div className="form-group"><label>Description</label><textarea className="form-input" rows={2} value={editProject.description} onChange={e => setEditProject({ ...editProject, description: e.target.value })} disabled={!canEditProject(editProject)} /></div>

                            <div className="glass-panel" style={{ padding: '16px', background: 'rgba(128,128,128,0.05)' }}>
                                <div className="flex-between" style={{ marginBottom: '12px' }}>
                                    <div className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: 600 }}>Linked Tasks ({getLinkedTasks(editProject.id).length})</div>
                                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                        {(() => { const progress = getProjectProgress(editProject.id); if (!progress) return null; return <span className="marker" style={{ fontSize: '11px' }}>{progress.done}/{progress.total} done</span>; })()}
                                        <button className="outline-btn" onClick={() => {
                                            if (!confirmDiscardIfDirty()) return;
                                            setSelectedProject(null); setEditProject(null);
                                            navigate('/tasks', { state: { filterProjectId: editProject.id } });
                                        }} style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <ExternalLink size={10} /> View All
                                        </button>
                                    </div>
                                </div>

                                {getLinkedTasks(editProject.id).length === 0 ? (
                                    <div className="marker" style={{ fontSize: '12px', textAlign: 'center', padding: '12px' }}>No tasks linked to this project yet.</div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
                                        {getLinkedTasks(editProject.id).map(task => {
                                            const Icon = task.status === 'done' ? CheckSquare : task.status === 'blocked' ? AlertTriangle : Clock;
                                            const iconColor = task.status === 'done' ? 'var(--ubv-success)' : task.status === 'blocked' ? 'var(--ubv-danger)' : 'var(--ubv-text-muted)';
                                            return (
                                                <div key={task.id} className="glass-panel" style={{ padding: '8px 12px', background: 'rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }} onClick={() => {
                                                    if (!confirmDiscardIfDirty()) return;
                                                    setSelectedProject(null); setEditProject(null);
                                                    navigate('/tasks', { state: { openTaskId: task.id } });
                                                }}>
                                                    <Icon size={12} color={iconColor} />
                                                    <div style={{ flex: 1, fontSize: '12px', textDecoration: task.status === 'done' ? 'line-through' : 'none', opacity: task.status === 'done' ? 0.6 : 1 }}>{task.title}</div>
                                                    <span className="marker" style={{ fontSize: '10px' }}>{getUserName(task.assignee_id)}</span>
                                                    {getStatusBadge(task.status)}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {canWrite && (
                                    <div style={{ borderTop: '1px solid var(--ubv-border)', paddingTop: '12px', display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: '8px', alignItems: 'end' }}>
                                        <div className="form-group" style={{ marginBottom: 0 }}><label style={{ fontSize: '11px' }}>New Task</label><input type="text" className="form-input" placeholder="Task title..." value={quickTask.title} onChange={e => setQuickTask({ ...quickTask, title: e.target.value })} style={{ padding: '8px 12px', fontSize: '12px' }} /></div>
                                        <div className="form-group" style={{ marginBottom: 0 }}><label style={{ fontSize: '11px' }}>Assignee</label><select className="form-input" value={quickTask.assignee_id} onChange={e => setQuickTask({ ...quickTask, assignee_id: e.target.value })} style={{ padding: '8px 12px', fontSize: '12px' }}><option value="">Select...</option>{roster.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
                                        <div className="form-group" style={{ marginBottom: 0 }}><label style={{ fontSize: '11px' }}>Due</label><input type="date" className="form-input" value={quickTask.due_date} onChange={e => setQuickTask({ ...quickTask, due_date: e.target.value })} style={{ padding: '8px 12px', fontSize: '12px' }} /></div>
                                        <button className="action-btn" onClick={handleQuickAddTask} disabled={addingTask} style={{ padding: '8px 14px', fontSize: '12px', marginBottom: '16px' }}>{addingTask ? '...' : 'Add'}</button>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px', borderTop: '1px solid var(--ubv-border)', paddingTop: '16px' }}>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                {canEditProject(selectedProject) && (
                                    <>
                                        <button className="outline-btn" onClick={handleArchiveToggle} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Archive size={16} /> {selectedProject.archived ? 'Unarchive' : 'Archive'}</button>
                                        <button className="outline-btn" onClick={handleDelete} style={{ color: 'var(--ubv-danger)', borderColor: 'var(--ubv-danger)', display: 'flex', alignItems: 'center', gap: '6px' }}><Trash2 size={16} /> Delete</button>
                                    </>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <button className="outline-btn" onClick={() => { if (confirmDiscardIfDirty()) { setSelectedProject(null); setEditProject(null); } }}>Close</button>
                                {canEditProject(selectedProject) && <button className="action-btn" onClick={handleSaveEdit} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Save size={16} /> Save Changes</button>}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {isImportOpen && (
                <div className="modal-overlay open" onClick={() => { setIsImportOpen(false); setImportRows([]); }} style={{ zIndex: 99999 }}>
                    <div className="modal-content glass-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '900px', width: '90vw', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">Import Historical Projects</h2>
                            <button className="modal-close" onClick={() => { setIsImportOpen(false); setImportRows([]); }}><X size={20} /></button>
                        </div>

                        {importRows.length === 0 ? (
                            <div style={{ flex: 1, padding: '32px', textAlign: 'center' }}>
                                <Upload size={48} color="var(--ubv-brand-gradient-start)" style={{ marginBottom: '16px' }} />
                                <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>Select a CSV or text file</h3>
                                <p className="marker" style={{ marginBottom: '24px' }}>One project per line. First line is the header.</p>

                                <input
                                    type="file"
                                    accept=".csv,.txt,.tsv"
                                    onChange={handleFileSelect}
                                    style={{ display: 'none' }}
                                    ref={fileInputRef}
                                />
                                <button className="action-btn" onClick={() => fileInputRef.current?.click()}>
                                    Choose File
                                </button>

                                <div style={{ marginTop: '24px', padding: '16px', background: 'rgba(128,128,128,0.05)', borderRadius: '8px', textAlign: 'left', fontSize: '12px' }}>
                                    <div className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '1px' }}>
                                        Expected Columns
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <div><strong>name</strong> or <strong>project_name</strong> or <strong>title</strong> <em>(required)</em></div>
                                        <div><code>description</code>, <code>client_name</code>/<code>client</code>, <code>priority</code> (low/medium/high), <code>status</code> (todo/in_progress/review/done)</div>
                                        <div><code>project_manager_name</code>/<code>project_manager</code>/<code>pm</code> <em>or</em> <code>project_manager_id</code></div>
                                        <div><code>start_date</code>, <code>target_end_date</code>/<code>due_date</code> (YYYY-MM-DD)</div>
                                        <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--ubv-text-muted)' }}>Extra columns like <code>tracker_no</code>, <code>reference</code>, <code>type</code>, <code>date_submitted</code> will be folded into the description (optional, toggleable on import).</div>
                                    </div>
                                    <button className="text-btn" onClick={downloadTemplate} style={{ fontSize: '11px', marginTop: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                        <Download size={12} /> Download Template CSV
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div style={{ flex: 1, overflow: 'auto', marginTop: '16px' }}>
                                <div style={{ marginBottom: '12px', fontSize: '13px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <span><strong style={{ color: 'var(--ubv-success)' }}>{validCount}</strong> valid</span>
                                    {warnCount > 0 && <span style={{ color: 'var(--ubv-warning)' }}><strong>{warnCount}</strong> with warnings</span>}
                                    {invalidCount > 0 && <span style={{ color: 'var(--ubv-danger)' }}><strong>{invalidCount}</strong> invalid (will be skipped)</span>}
                                    {extrasInFile && (
                                        <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                                            <input type="checkbox" checked={includeExtras} onChange={e => setIncludeExtras(e.target.checked)} />
                                            Include extra columns in description
                                        </label>
                                    )}
                                </div>
                                <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                                    <thead>
                                        <tr style={{ borderBottom: '1px solid var(--ubv-border)', position: 'sticky', top: 0, background: 'var(--ubv-bg-elevated)' }}>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>#</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Name</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Client</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Status</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>PM</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Start</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>End</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Extras</th>
                                            <th style={{ textAlign: 'left', padding: '8px' }}>Result</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {importRows.map((row, idx) => (
                                            <tr key={idx} style={{ borderBottom: '1px solid var(--ubv-border)', opacity: row.valid ? 1 : 0.5 }}>
                                                <td style={{ padding: '8px' }}>{row.lineNumber}</td>
                                                <td style={{ padding: '8px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.name}>{row.name || <em>—</em>}</td>
                                                <td style={{ padding: '8px', maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.client_name}>{row.client_name || <em>—</em>}</td>
                                                <td style={{ padding: '8px' }}>{row.status || <em>—</em>}</td>
                                                <td style={{ padding: '8px' }}>{row.project_manager_display || <em>—</em>}</td>
                                                <td style={{ padding: '8px' }}>{row.start_date || <em>—</em>}</td>
                                                <td style={{ padding: '8px' }}>{row.target_end_date || <em>—</em>}</td>
                                                <td style={{ padding: '8px', fontSize: '11px', color: 'var(--ubv-text-muted)' }}>
                                                    {row.extras ? Object.entries(row.extras).map(([k, v]) => `${k}:${v}`).join(' · ') : <em>—</em>}
                                                </td>
                                                <td style={{ padding: '8px' }}>
                                                    {row.valid ? (
                                                        row.warning ? (
                                                            <span className="badge warning">{row.warning}</span>
                                                        ) : (
                                                            <span className="badge success">✓</span>
                                                        )
                                                    ) : (
                                                        <span className="badge danger">{row.error}</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px', borderTop: '1px solid var(--ubv-border)', paddingTop: '16px', flexShrink: 0 }}>
                            <div>
                                {importRows.length > 0 && (
                                    <button className="outline-btn" onClick={() => setImportRows([])}>Choose Different File</button>
                                )}
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button className="outline-btn" onClick={() => { setIsImportOpen(false); setImportRows([]); }}>Cancel</button>
                                {importRows.length > 0 && (
                                    <button
                                        className="action-btn"
                                        onClick={handleImportConfirm}
                                        disabled={validCount === 0}
                                    >
                                        Import {validCount} Project{validCount === 1 ? '' : 's'}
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