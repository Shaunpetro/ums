// Path: ums-app/src/pages/Dashboard.tsx
// Purpose: Dynamic Dashboard pulling recent files, assigned tasks, today's meetings, and active projects.
// Note: Active Tenders + Invoice Tracker remain mocked until their pipelines go live (Stage 10+).

import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext, useNavigate, Link } from 'react-router-dom';
import { listen } from '@tauri-apps/api/event';
import {
    FileText, Clock, Settings, FileSpreadsheet, FileImage, FileArchive, ArrowRight,
    Calendar as CalendarIcon, FolderKanban, AlertCircle, Video, MapPin, HelpCircle,
} from 'lucide-react';

interface S3Object {
    key: string;
    size: number;
    is_folder: boolean;
    last_modified: string | null;
}

interface Task {
    id: string;
    title: string;
    status: string;
    priority: string;
    assignee_id: string;
    due_date: string | null;
    archived: boolean;
}

interface CalendarEvent {
    id: string;
    title: string;
    start_time: string;
    end_time: string;
    location_type: string;
    location: string;
    meeting_link: string;
    dept: string;
}

interface Project {
    id: string;
    name: string;
    status: string;
    priority: string;
    project_manager_id: string;
    target_end_date: string | null;
    archived: boolean;
}

const DEPT_COLORS: Record<string, string> = {
    Executive: '#EB6F65',
    Finance: '#2BB673',
    HR: '#F5AB82',
    Management: '#4a3b6b',
};

export default function Dashboard() {
    const { user } = useOutletContext<any>();
    const navigate = useNavigate();
    const orgId = (user?.org || '').replace(/ /g, '_');

    const [recentFiles, setRecentFiles] = useState<S3Object[]>([]);
    const [myTasks, setMyTasks] = useState<Task[]>([]);
    const [todayMeetings, setTodayMeetings] = useState<CalendarEvent[]>([]);
    const [myProjects, setMyProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        const results = await Promise.allSettled([
            invoke<S3Object[]>('list_files', { prefix: `${user.path}/` }),
            invoke<string>('read_tasks', { orgId, forceRefresh: false }),
            invoke<string>('read_calendar', { orgId, forceRefresh: false }),
            invoke<string>('read_projects', { orgId, forceRefresh: false }),
        ]);

        if (results[0].status === 'fulfilled') {
            const files = results[0].value as S3Object[];
            setRecentFiles(
                files
                    .filter(f => !f.is_folder && f.last_modified)
                    .sort((a, b) => new Date(b.last_modified!).getTime() - new Date(a.last_modified!).getTime())
                    .slice(0, 3)
            );
        } else {
            console.error('Failed to fetch recent files:', results[0].reason);
        }

        if (results[1].status === 'fulfilled') {
            const parsed = JSON.parse(results[1].value as string);
            setMyTasks(
                (parsed.tasks || [])
                    .filter((t: Task) => t.assignee_id === user.id && t.status !== 'done' && !t.archived)
                    .sort((a: Task, b: Task) => {
                        if (!a.due_date) return 1;
                        if (!b.due_date) return -1;
                        return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
                    })
            );
        } else {
            console.error('Failed to fetch tasks:', results[1].reason);
        }

        if (results[2].status === 'fulfilled') {
            const parsed = JSON.parse(results[2].value as string);
            const now = new Date();
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);
            setTodayMeetings(
                (parsed.events || [])
                    .filter((e: CalendarEvent) => {
                        const s = new Date(e.start_time);
                        return s >= todayStart && s < todayEnd;
                    })
                    .sort((a: CalendarEvent, b: CalendarEvent) =>
                        new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
                    )
            );
        } else {
            console.error('Failed to fetch calendar:', results[2].reason);
        }

        if (results[3].status === 'fulfilled') {
            const parsed = JSON.parse(results[3].value as string);
            setMyProjects(
                (parsed.projects || [])
                    .filter((p: Project) => p.project_manager_id === user.id && p.status !== 'done' && !p.archived)
                    .sort((a: Project, b: Project) => {
                        if (!a.target_end_date) return 1;
                        if (!b.target_end_date) return -1;
                        return new Date(a.target_end_date).getTime() - new Date(b.target_end_date).getTime();
                    })
            );
        } else {
            console.error('Failed to fetch projects:', results[3].reason);
        }

        setLoading(false);
    };

    useEffect(() => {
        fetchData();
        const unlisten = listen<string>('pipeline-updated', (event) => {
            if (['tasks', 'calendar', 'projects'].includes(event.payload)) fetchData();
        });
        return () => { unlisten.then(f => f()); };
    }, [orgId]);

    const getFileVisuals = (fileName: string) => {
        const ext = fileName.split('.').pop()?.toLowerCase() || '';
        if (['pdf'].includes(ext)) return { icon: <FileText size={32} />, color: '#EB6F65' };
        if (['doc', 'docx', 'txt', 'rtf'].includes(ext)) return { icon: <FileText size={32} />, color: '#4B9CD3' };
        if (['xls', 'xlsx', 'csv'].includes(ext)) return { icon: <FileSpreadsheet size={32} />, color: '#2BB673' };
        if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return { icon: <FileArchive size={32} />, color: '#F5AB82' };
        if (['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'].includes(ext)) return { icon: <FileImage size={32} />, color: '#9B59B6' };
        return { icon: <FileText size={32} />, color: 'var(--ubv-text-muted)' };
    };

    const formatDateTime = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-ZA', {
            month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
        });
    };

    const formatMeetingTime = (dateString: string) => {
        return new Date(dateString).toLocaleTimeString('en-ZA', {
            hour: '2-digit', minute: '2-digit', hour12: false,
        });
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

    const dueTodayCount = myTasks.filter(t => isToday(t.due_date)).length;
    const overdueCount = myTasks.filter(t => isOverdue(t.due_date)).length;

    const displayTasks = myTasks.slice(0, 5);
    const displayMeetings = todayMeetings.slice(0, 3);
    const displayProjects = myProjects.slice(0, 3);

    const getLocationIcon = (e: CalendarEvent) => {
        if (e.location_type === 'online') return <Video size={11} />;
        if (e.location_type === 'physical') return <MapPin size={11} />;
        return <HelpCircle size={11} />;
    };

    const statCardStyle: React.CSSProperties = {
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
    };

    const statLabelStyle: React.CSSProperties = {
        fontSize: '11px',
        textTransform: 'uppercase',
        letterSpacing: '1px',
        opacity: 0.75,
    };

    return (
        <div className="dashboard-page">
            <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>
                        Welcome back, {user.name}
                    </h1>
                    <p className="marker">Here is your overview for {user.dept} at {user.org}.</p>
                </div>
                <button className="action-btn" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Settings size={16} /> Customize Layout
                </button>
            </div>

            {/* Stat row — live, derived from My Tasks / Calendar / Projects */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div className="glass-panel" style={statCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ubv-warning)' }}>
                        <Clock size={16} />
                        <span className="marker" style={statLabelStyle}>My Tasks Due Today</span>
                    </div>
                    <h2 style={{ fontSize: '28px', fontWeight: 600 }}>{dueTodayCount}</h2>
                </div>
                <div className="glass-panel" style={statCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: overdueCount > 0 ? 'var(--ubv-danger)' : 'var(--ubv-text-muted)' }}>
                        <AlertCircle size={16} />
                        <span className="marker" style={statLabelStyle}>Overdue</span>
                    </div>
                    <h2 style={{ fontSize: '28px', fontWeight: 600, color: overdueCount > 0 ? 'var(--ubv-danger)' : 'var(--ubv-text-main)' }}>{overdueCount}</h2>
                </div>
                <div className="glass-panel" style={statCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ubv-brand-gradient-start)' }}>
                        <CalendarIcon size={16} />
                        <span className="marker" style={statLabelStyle}>Meetings Today</span>
                    </div>
                    <h2 style={{ fontSize: '28px', fontWeight: 600 }}>{todayMeetings.length}</h2>
                </div>
                <div className="glass-panel" style={statCardStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ubv-success)' }}>
                        <FolderKanban size={16} />
                        <span className="marker" style={statLabelStyle}>Active Projects</span>
                    </div>
                    <h2 style={{ fontSize: '28px', fontWeight: 600 }}>{myProjects.length}</h2>
                </div>
            </div>

            {/* REAL Recent Files Widget */}
            <div className="glass-panel" style={{ padding: '24px', marginBottom: '16px' }}>
                <div className="flex-between" style={{ borderBottom: '1px solid var(--ubv-border)', paddingBottom: '16px', marginBottom: '20px' }}>
                    <h3 style={{ fontSize: '20px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Clock size={20} /> Your Recent Uploads
                    </h3>
                    <Link to="/storage" className="text-btn" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        View All <ArrowRight size={16} />
                    </Link>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                    {loading ? (
                        <div className="marker" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '20px' }}>Fetching your files...</div>
                    ) : recentFiles.length === 0 ? (
                        <div className="marker" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '20px' }}>You haven't uploaded any files yet.</div>
                    ) : (
                        recentFiles.map(file => {
                            const visuals = getFileVisuals(file.key);
                            const fileName = file.key.split('/').pop();
                            return (
                                <div key={file.key} className="glass-panel" style={{ padding: '20px', display: 'flex', alignItems: 'center', gap: '16px', background: 'rgba(128,128,128,0.03)' }}>
                                    <div style={{ color: visuals.color }}>{visuals.icon}</div>
                                    <div style={{ flex: 1, overflow: 'hidden' }}>
                                        <div style={{ fontWeight: 600, fontSize: '15px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '4px' }}>
                                            {fileName}
                                        </div>
                                        <div className="marker" style={{ fontSize: '12px' }}>
                                            {formatDateTime(file.last_modified!)}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Widgets grid: 3 live + 2 mocked */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>

                {/* My Tasks Widget (LIVE) */}
                <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <div className="flex-between" style={{ borderBottom: '1px solid var(--ubv-border)', paddingBottom: '12px', marginBottom: '16px' }}>
                        <h3 style={{ fontSize: '18px', fontWeight: 500 }}>My Tasks</h3>
                        <Link to="/tasks" className="text-btn" style={{ fontSize: '12px' }}>View All</Link>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {loading ? (
                            <div className="marker" style={{ padding: '12px', textAlign: 'center' }}>Loading...</div>
                        ) : displayTasks.length === 0 ? (
                            <div className="marker" style={{ padding: '12px', textAlign: 'center' }}>No active tasks assigned to you.</div>
                        ) : (
                            displayTasks.map(task => {
                                const overdue = isOverdue(task.due_date);
                                const today = isToday(task.due_date);
                                return (
                                    <div
                                        key={task.id}
                                        className="glass-panel"
                                        onClick={() => navigate('/tasks', { state: { openTaskId: task.id } })}
                                        style={{ padding: '12px', background: 'rgba(128,128,128,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderLeft: overdue ? '3px solid var(--ubv-danger)' : task.priority === 'high' ? '3px solid var(--ubv-danger)' : '3px solid transparent' }}
                                    >
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div style={{ fontWeight: 500, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</div>
                                            <div className="marker" style={{ fontSize: '11px', color: overdue ? 'var(--ubv-danger)' : today ? 'var(--ubv-warning)' : undefined }}>
                                                {task.due_date ? (overdue ? 'Overdue: ' : today ? 'Due today: ' : 'Due: ') + new Date(task.due_date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' }) : 'No due date'}
                                            </div>
                                        </div>
                                        <span className={`badge ${task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'success'}`} style={{ marginLeft: '8px', flexShrink: 0 }}>{task.priority}</span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Today's Meetings Widget (LIVE — new in 09a) */}
                <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <div className="flex-between" style={{ borderBottom: '1px solid var(--ubv-border)', paddingBottom: '12px', marginBottom: '16px' }}>
                        <h3 style={{ fontSize: '18px', fontWeight: 500 }}>Today's Meetings</h3>
                        <Link to="/calendar" className="text-btn" style={{ fontSize: '12px' }}>View Calendar</Link>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {loading ? (
                            <div className="marker" style={{ padding: '12px', textAlign: 'center' }}>Loading...</div>
                        ) : displayMeetings.length === 0 ? (
                            <div className="marker" style={{ padding: '12px', textAlign: 'center' }}>No meetings today.</div>
                        ) : (
                            displayMeetings.map(meeting => (
                                <div
                                    key={meeting.id}
                                    className="glass-panel"
                                    onClick={() => navigate('/calendar')}
                                    style={{ padding: '12px', background: 'rgba(128,128,128,0.05)', cursor: 'pointer', borderLeft: `3px solid ${DEPT_COLORS[meeting.dept] || 'var(--ubv-border)'}` }}
                                >
                                    <div style={{ fontWeight: 500, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meeting.title}</div>
                                    <div className="marker" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                                        <span>{formatMeetingTime(meeting.start_time)} – {formatMeetingTime(meeting.end_time)}</span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                                            {getLocationIcon(meeting)}
                                            {meeting.location_type === 'online' ? (meeting.location || 'Online') : meeting.location_type === 'physical' ? (meeting.location || 'In person') : 'TBD'}
                                        </span>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* My Active Projects Widget (LIVE — new in 09a) */}
                <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <div className="flex-between" style={{ borderBottom: '1px solid var(--ubv-border)', paddingBottom: '12px', marginBottom: '16px' }}>
                        <h3 style={{ fontSize: '18px', fontWeight: 500 }}>My Active Projects</h3>
                        <Link to="/projects" className="text-btn" style={{ fontSize: '12px' }}>View All</Link>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {loading ? (
                            <div className="marker" style={{ padding: '12px', textAlign: 'center' }}>Loading...</div>
                        ) : displayProjects.length === 0 ? (
                            <div className="marker" style={{ padding: '12px', textAlign: 'center' }}>You're not managing any active projects.</div>
                        ) : (
                            displayProjects.map(project => {
                                const overdue = isOverdue(project.target_end_date);
                                return (
                                    <div
                                        key={project.id}
                                        className="glass-panel"
                                        onClick={() => navigate('/projects', { state: { openProjectId: project.id } })}
                                        style={{ padding: '12px', background: 'rgba(128,128,128,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', borderLeft: overdue ? '3px solid var(--ubv-danger)' : project.priority === 'high' ? '3px solid var(--ubv-danger)' : '3px solid transparent' }}
                                    >
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div style={{ fontWeight: 500, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{project.name}</div>
                                            <div className="marker" style={{ fontSize: '11px', color: overdue ? 'var(--ubv-danger)' : undefined }}>
                                                {project.target_end_date ? (overdue ? 'Overdue: ' : 'Due: ') + new Date(project.target_end_date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' }) : 'No deadline'}
                                            </div>
                                        </div>
                                        <span className={`badge ${project.priority === 'high' ? 'danger' : project.priority === 'medium' ? 'warning' : 'success'}`} style={{ marginLeft: '8px', flexShrink: 0 }}>{project.priority}</span>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Active Tenders Widget (Still Mocked) */}
                <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 500, borderBottom: '1px solid var(--ubv-border)', paddingBottom: '12px', marginBottom: '16px' }}>
                        Active Tenders
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div className="glass-panel" style={{ padding: '12px', background: 'rgba(128,128,128,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <div style={{ fontWeight: 500, fontSize: '14px' }}>North Shaft Expansion</div>
                                <div className="marker" style={{ fontSize: '11px' }}>Due: 3 days</div>
                            </div>
                            <span className="badge warning">Drafting</span>
                        </div>
                    </div>
                </div>

                {/* Invoice Tracker Widget (Still Mocked) */}
                <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column' }}>
                    <h3 style={{ fontSize: '18px', fontWeight: 500, borderBottom: '1px solid var(--ubv-border)', paddingBottom: '12px', marginBottom: '16px' }}>
                        Invoice Tracker
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div className="glass-panel" style={{ padding: '12px', background: 'rgba(128,128,128,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <div style={{ fontWeight: 500, fontSize: '14px' }}>INV-2026-089</div>
                                <div className="marker" style={{ fontSize: '11px' }}>R 45,000.00</div>
                            </div>
                            <span className="badge danger">Unsent</span>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
}