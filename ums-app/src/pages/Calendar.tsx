// Path: ums-app/src/pages/Calendar.tsx
// Purpose: Calendar with tasks/projects linked as read-only shadow events and cross-module navigation.

import { useEffect, useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { listen } from '@tauri-apps/api/event';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { X, Download, RefreshCw, MapPin, Video, HelpCircle, Lock } from 'lucide-react';
import { createEvent } from 'ics';
import { useToast } from '../context/ToastContext';

interface CalendarEvent {
    id: string;
    title: string;
    description: string;
    start_time: string;
    end_time: string;
    all_day: boolean;
    location_type: string;
    location: string;
    meeting_link: string;
    meeting_notes: string;
    dept: string;
    created_by: string;
    attendees: string[];
    recurrence: string | null;
}

interface TaskStub {
    id: string;
    title: string;
    due_date: string | null;
    status: string;
    archived: boolean;
    priority: string;
    assignee_id: string;
}

interface ProjectStub {
    id: string;
    name: string;
    target_end_date: string | null;
    status: string;
    archived: boolean;
    project_manager_id: string;
}

interface RosterUser {
    id: string;
    name: string;
    role: string;
    dept: string;
}

const PLATFORMS = [
    { value: 'Google Meet', label: 'Google Meet' },
    { value: 'Microsoft Teams', label: 'Microsoft Teams' },
    { value: 'Zoom', label: 'Zoom' },
    { value: 'Other', label: 'Other' },
];

const PRIORITY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
    high: { bg: 'rgba(235, 111, 101, 0.15)', border: '#EB6F65', text: '#EB6F65' },
    medium: { bg: 'rgba(245, 171, 130, 0.15)', border: '#F5AB82', text: '#F5AB82' },
    low: { bg: 'rgba(75, 156, 211, 0.12)', border: '#4B9CD3', text: '#4B9CD3' },
};
const PROJECT_SHADOW_BG = 'rgba(155, 89, 182, 0.12)';
const PROJECT_SHADOW_BORDER = '#9B59B6';
const AVATAR_COLORS = ['#EB6F65', '#4a3b6b', '#2BB673', '#F5AB82', '#6ee7a0', '#9B59B6', '#4B9CD3', '#D4A017'];

const DEPT_COLORS: Record<string, string> = {
    Executive: '#EB6F65',
    Finance: '#2BB673',
    HR: '#F5AB82',
    Management: '#4a3b6b',
};

const formatLocal = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function Calendar() {
    const { user } = useOutletContext<any>();
    const { toast } = useToast();
    const navigate = useNavigate();
    const orgId = (user?.org || '').replace(/ /g, '_');
    const calendarRef = useRef<any>(null);

    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [tasks, setTasks] = useState<TaskStub[]>([]);
    const [projects, setProjects] = useState<ProjectStub[]>([]);
    const [roster, setRoster] = useState<RosterUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
    const [formData, setFormData] = useState({
        title: '', description: '',
        start_time: '', end_time: '', all_day: false,
        location_type: 'tbd', location: '', meeting_link: '', meeting_notes: '',
        dept: 'Executive', attendees: [] as string[]
    });

    const fetchData = async (force = false) => {
        if (force) setIsRefreshing(true);
        try {
            const rawCal = await invoke<string>('read_calendar', { orgId, forceRefresh: force });
            setEvents(JSON.parse(rawCal).events || []);

            const rawTasks = await invoke<string>('read_tasks', { orgId, forceRefresh: false });
            const parsedTasks = JSON.parse(rawTasks).tasks || [];
            setTasks(parsedTasks.filter((t: any) => !t.archived && t.status !== 'done' && t.due_date).map((t: any) => ({
                id: t.id,
                title: t.title,
                due_date: t.due_date,
                status: t.status,
                archived: t.archived,
                priority: t.priority || 'medium',
                assignee_id: t.assignee_id,
            })));

            const rawProjects = await invoke<string>('read_projects', { orgId, forceRefresh: false });
            const parsedProjects = JSON.parse(rawProjects).projects || [];
            setProjects(parsedProjects.filter((p: any) => !p.archived && p.status !== 'done' && p.target_end_date).map((p: any) => ({
                id: p.id,
                name: p.name,
                target_end_date: p.target_end_date,
                status: p.status,
                archived: p.archived,
                project_manager_id: p.project_manager_id,
            })));

            if (roster.length === 0) {
                try {
                    const rawRoster = await invoke<string>('fetch_autentico_users');
                    setRoster(JSON.parse(rawRoster));
                } catch (err) {
                    console.warn('Roster unavailable:', err);
                }
            }
        } catch (err) {
            console.error(err);
            toast('Failed to load calendar', 'error');
        } finally {
            setLoading(false);
            if (force) setIsRefreshing(false);
        }
    };

    useEffect(() => {
        fetchData(false);

        const unlisten = listen<string>('pipeline-updated', (event) => {
            if (event.payload === 'calendar') fetchData(false);
            if (event.payload === 'tasks') fetchData(false);
            if (event.payload === 'projects') fetchData(false);
        });

        return () => { unlisten.then(f => f()); };
    }, [orgId]);

    const saveEvents = async (updatedEvents: CalendarEvent[]) => {
        setEvents(updatedEvents);
        try {
            await invoke('write_calendar', {
                orgId,
                calendarJson: JSON.stringify({ schema_version: 1, events: updatedEvents })
            });
        } catch (err) {
            toast('Failed to save events', 'error');
        }
    };

    const canEdit = (evt: CalendarEvent) => {
        return evt.created_by === user.id ||
               ['super_admin', 'devops_admin', 'pm', 'pa'].includes(user.role);
    };

    const handleEventDrop = (info: any) => {
        const sourceType = info.event.extendedProps.sourceType;
        if (sourceType === 'task' || sourceType === 'project') {
            info.revert();
            return;
        }
        if (!canEdit(info.event.extendedProps.raw)) {
            info.revert();
            toast('You do not have permission to move this event.', 'error');
            return;
        }
        const updated = events.map(e =>
            e.id === info.event.id ? { ...e, start_time: info.event.start.toISOString(), end_time: info.event.end?.toISOString() || e.end_time } : e
        );
        saveEvents(updated);
    };

    const handleDateSelect = (info: any) => {
        setSelectedEvent(null);
        setFormData({
            title: '', description: '',
            start_time: formatLocal(info.start), end_time: formatLocal(info.end),
            all_day: info.allDay,
            location_type: 'tbd', location: '', meeting_link: '', meeting_notes: '',
            dept: 'Executive', attendees: []
        });
        setIsModalOpen(true);
        if (calendarRef.current) calendarRef.current.getApi().unselect();
    };

    const handleDateClick = (info: any) => {
        setSelectedEvent(null);
        const start = new Date(info.dateStr + 'T09:00');
        const end = new Date(info.dateStr + 'T10:00');
        setFormData({
            title: '', description: '',
            start_time: formatLocal(start), end_time: formatLocal(end),
            all_day: false,
            location_type: 'tbd', location: '', meeting_link: '', meeting_notes: '',
            dept: 'Executive', attendees: []
        });
        setIsModalOpen(true);
    };

    const handleEventClick = (info: any) => {
        const sourceType = info.event.extendedProps.sourceType;

        if (sourceType === 'task') {
            const task = info.event.extendedProps.raw;
            navigate('/tasks', { state: { openTaskId: task.id } });
            return;
        }
        if (sourceType === 'project') {
            const project = info.event.extendedProps.raw;
            navigate('/projects', { state: { openProjectId: project.id } });
            return;
        }

        const raw = info.event.extendedProps.raw as CalendarEvent;
        setSelectedEvent(raw);
        setFormData({
            title: raw.title,
            description: raw.description || '',
            start_time: raw.start_time.slice(0, 16),
            end_time: raw.end_time.slice(0, 16),
            all_day: raw.all_day,
            location_type: raw.location_type || 'tbd',
            location: raw.location || '',
            meeting_link: raw.meeting_link || '',
            meeting_notes: raw.meeting_notes || '',
            dept: raw.dept,
            attendees: raw.attendees || []
        });
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!formData.title) { toast('Title is required', 'error'); return; }
        if (formData.location_type === 'physical' && !formData.location.trim()) {
            toast('Physical address is required for in-person meetings', 'error');
            return;
        }
        if (formData.location_type === 'online') {
            if (!formData.location.trim()) { toast('Please pick a platform', 'error'); return; }
            if (!formData.meeting_link.trim()) { toast('Meeting link is required for online meetings', 'error'); return; }
        }

        // Validate dates before calling toISOString (prevents crash on invalid input)
        const startDate = new Date(formData.start_time);
        const endDate = new Date(formData.end_time);
        if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
            toast('Invalid start or end time', 'error');
            return;
        }
        if (endDate.getTime() <= startDate.getTime()) {
            toast('End time must be after start time', 'error');
            return;
        }

        if (selectedEvent) {
            const updated = events.map(e => e.id === selectedEvent.id ? {
                ...e,
                title: formData.title,
                description: formData.description,
                start_time: startDate.toISOString(),
                end_time: endDate.toISOString(),
                location_type: formData.location_type,
                location: formData.location,
                meeting_link: formData.meeting_link,
                meeting_notes: formData.meeting_notes,
                dept: formData.dept,
                attendees: formData.attendees,
            } : e);
            await saveEvents(updated);
        } else {
            const newEvt: CalendarEvent = {
                id: `evt-${Date.now()}`,
                title: formData.title,
                description: formData.description,
                start_time: startDate.toISOString(),
                end_time: endDate.toISOString(),
                all_day: formData.all_day,
                location_type: formData.location_type,
                location: formData.location,
                meeting_link: formData.meeting_link,
                meeting_notes: formData.meeting_notes,
                dept: formData.dept,
                created_by: user.id,
                attendees: formData.attendees,
                recurrence: null,
            };
            await saveEvents([...events, newEvt]);
        }
        setIsModalOpen(false);
        toast(selectedEvent ? 'Event updated' : 'Event created', 'success');
    };

    const handleDelete = async () => {
        if (!selectedEvent || !canEdit(selectedEvent)) return;
        if (!window.confirm('Delete this event?')) return;
        await saveEvents(events.filter(e => e.id !== selectedEvent.id));
        setIsModalOpen(false);
        toast('Event deleted', 'success');
    };

    const handleExportICS = (evt: CalendarEvent) => {
        const start = new Date(evt.start_time);
        const end = new Date(evt.end_time);
        const { error, value } = createEvent({
            title: evt.title,
            description: evt.description,
            location: evt.location_type === 'online' ? `${evt.location} - ${evt.meeting_link}` : evt.location,
            start: [start.getFullYear(), start.getMonth() + 1, start.getDate(), start.getHours(), start.getMinutes()],
            end: [end.getFullYear(), end.getMonth() + 1, end.getDate(), end.getHours(), end.getMinutes()],
        });
        if (!error && value) {
            const blob = new Blob([value], { type: 'text/calendar;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${evt.title.replace(/\s+/g, '_')}.ics`;
            link.click();
        } else {
            toast('Failed to generate ICS', 'error');
        }
    };

    const getDeptColor = (dept: string) => DEPT_COLORS[dept] || '#a6a19a';

    const getAssigneeInitial = (id: string) => {
        const u = roster.find(r => r.id === id);
        return u ? u.name.charAt(0).toUpperCase() : '?';
    };

    const getAvatarColor = (id: string) => {
        let hash = 0;
        for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
        return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
    };

    const toggleAttendee = (id: string) => {
        setFormData(prev => ({
            ...prev,
            attendees: prev.attendees.includes(id)
                ? prev.attendees.filter(a => a !== id)
                : [...prev.attendees, id]
        }));
    };

    if (loading) return <div className="marker" style={{ padding: '48px' }}>Loading Calendar...</div>;

    const isViewingReadOnly = selectedEvent ? !canEdit(selectedEvent) : false;

    const combinedEvents = [
        ...events.map(e => ({
            id: e.id,
            title: e.title,
            start: e.start_time,
            end: e.end_time,
            allDay: e.all_day,
            backgroundColor: getDeptColor(e.dept),
            borderColor: getDeptColor(e.dept),
            textColor: '#ffffff',
            extendedProps: { raw: e, sourceType: 'event' }
        })),
        ...tasks.map(t => {
            const pc = PRIORITY_COLORS[t.priority] || PRIORITY_COLORS.medium;
            return {
                id: `task-shadow-${t.id}`,
                title: `Task: ${t.title}`,
                start: t.due_date!.slice(0, 10),
                allDay: true,
                backgroundColor: pc.bg,
                borderColor: pc.border,
                textColor: pc.text,
                editable: false,
                startEditable: false,
                durationEditable: false,
                extendedProps: { raw: t, sourceType: 'task' }
            };
        }),
        ...projects.map(p => ({
            id: `project-shadow-${p.id}`,
            title: `Deadline: ${p.name}`,
            start: p.target_end_date!.slice(0, 10),
            allDay: true,
            backgroundColor: PROJECT_SHADOW_BG,
            borderColor: PROJECT_SHADOW_BORDER,
            textColor: PROJECT_SHADOW_BORDER,
            editable: false,
            startEditable: false,
            durationEditable: false,
            extendedProps: { raw: p, sourceType: 'project' }
        }))
    ];

    const renderEventContent = (arg: any) => {
        const sourceType = arg.event.extendedProps.sourceType;
        if (sourceType === 'event') {
            return (
                <div style={{ padding: '1px 4px', fontSize: '11px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {arg.event.title}
                </div>
            );
        }
        const raw = arg.event.extendedProps.raw;
        const assigneeId = sourceType === 'task' ? raw.assignee_id : raw.project_manager_id;
        const initial = getAssigneeInitial(assigneeId);
        const avatarColor = getAvatarColor(assigneeId);
        return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '1px 4px', fontSize: '11px', overflow: 'hidden', width: '100%' }}>
                <span style={{ width: '14px', height: '14px', borderRadius: '50%', background: avatarColor, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', fontWeight: 600, flexShrink: 0 }}>{initial}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{arg.event.title}</span>
            </div>
        );
    };

    return (
        <div className="calendar-page" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>Calendar & Meetings</h1>
                    <p className="marker">
                        Meetings, task deadlines, and project milestones. Click any item to jump to its source.
                    </p>
                </div>
                <button className="icon-btn" onClick={() => fetchData(true)} disabled={isRefreshing} title="Refresh from cloud">
                    <RefreshCw size={16} className={isRefreshing ? 'spin' : ''} />
                </button>
            </div>

            <div style={{ display: 'flex', gap: '20px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12px', color: 'var(--ubv-text-muted)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.7 }}>Task Due:</span>
                    {(['high', 'medium', 'low'] as const).map(p => (
                        <div key={p} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <div style={{ width: '10px', height: '10px', background: PRIORITY_COLORS[p].bg, border: `1px solid ${PRIORITY_COLORS[p].border}`, borderRadius: '2px' }}></div>
                            <span style={{ textTransform: 'capitalize' }}>{p}</span>
                        </div>
                    ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ width: '10px', height: '10px', background: PROJECT_SHADOW_BG, border: `1px solid ${PROJECT_SHADOW_BORDER}`, borderRadius: '2px' }}></div>
                    Project Deadline
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="marker" style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.7 }}>Meeting:</span>
                    {Object.entries(DEPT_COLORS).map(([label, color]) => (
                        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <div style={{ width: '10px', height: '10px', background: color, borderRadius: '2px' }}></div>
                            {label === 'Management' ? 'Mgmt' : label}
                        </div>
                    ))}
                </div>
            </div>

            <div className="glass-panel" style={{ padding: '24px', flex: 1 }}>
                <FullCalendar
                    ref={calendarRef}
                    plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
                    initialView="timeGridWeek"
                    headerToolbar={{
                        left: 'prev,next today',
                        center: 'title',
                        right: 'dayGridMonth,timeGridWeek,listWeek'
                    }}
                    eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
                    slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
                    slotMinTime="06:00:00"
                    slotMaxTime="22:00:00"
                    events={combinedEvents}
                    eventContent={renderEventContent}
                    editable={true}
                    selectable={true}
                    selectMirror={true}
                    eventDrop={handleEventDrop}
                    eventResize={handleEventDrop}
                    select={handleDateSelect}
                    dateClick={handleDateClick}
                    eventClick={handleEventClick}
                    height="100%"
                />
            </div>

            {isModalOpen && (
                <div className="modal-overlay open" onClick={() => setIsModalOpen(false)} style={{ zIndex: 99999 }}>
                    <div
                        className="modal-content glass-panel"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: '640px', width: '90vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
                    >
                        <div className="modal-header">
                            <h2 className="modal-title">{selectedEvent ? 'Event Details' : 'New Event'}</h2>
                            <button className="modal-close" onClick={() => setIsModalOpen(false)}><X size={20} /></button>
                        </div>

                        {isViewingReadOnly && (
                            <div style={{ padding: '10px 14px', background: 'rgba(245, 171, 130, 0.12)', border: '1px solid var(--ubv-warning)', borderRadius: '6px', fontSize: '12px', color: 'var(--ubv-warning)', marginTop: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Lock size={14} />
                                <span>Read-only. Only the creator or a manager can edit this event. You can still export to .ics.</span>
                            </div>
                        )}

                        <div style={{ flex: 1, overflowY: 'auto', paddingRight: '8px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '8px' }}>
                                <div className="form-group">
                                    <label>Event Title</label>
                                    <input type="text" className="form-input" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} disabled={isViewingReadOnly} />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                                    <div className="form-group">
                                        <label>Start Time</label>
                                        <input type="datetime-local" className="form-input" value={formData.start_time} onChange={e => setFormData({...formData, start_time: e.target.value})} disabled={isViewingReadOnly} />
                                    </div>
                                    <div className="form-group">
                                        <label>End Time</label>
                                        <input type="datetime-local" className="form-input" value={formData.end_time} onChange={e => setFormData({...formData, end_time: e.target.value})} disabled={isViewingReadOnly} />
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label>Department Color</label>
                                    <select className="form-input" value={formData.dept} onChange={e => setFormData({...formData, dept: e.target.value})} disabled={isViewingReadOnly}>
                                        <option value="Executive">Executive</option>
                                        <option value="Finance">Finance</option>
                                        <option value="HR">HR</option>
                                        <option value="Management">Management</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label>Meeting Type</label>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        {[
                                            { value: 'physical', label: 'Physical', icon: <MapPin size={14} /> },
                                            { value: 'online', label: 'Online', icon: <Video size={14} /> },
                                            { value: 'tbd', label: 'To Be Decided', icon: <HelpCircle size={14} /> }
                                        ].map(opt => (
                                            <button
                                                key={opt.value}
                                                onClick={() => setFormData({ ...formData, location_type: opt.value, location: '', meeting_link: '', meeting_notes: '' })}
                                                disabled={isViewingReadOnly}
                                                className={`outline-btn ${formData.location_type === opt.value ? 'active' : ''}`}
                                                style={{
                                                    flex: 1, padding: '10px', fontSize: '12px',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                                    borderColor: formData.location_type === opt.value ? 'var(--ubv-brand-gradient-start)' : 'var(--ubv-border)',
                                                    background: formData.location_type === opt.value ? 'rgba(235,111,101,0.1)' : 'transparent'
                                                }}
                                            >
                                                {opt.icon} {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {formData.location_type === 'physical' && (
                                    <div className="form-group">
                                        <label>Address</label>
                                        <input type="text" className="form-input" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} placeholder="e.g. Main Boardroom, VSC Mining HQ" disabled={isViewingReadOnly} />
                                    </div>
                                )}

                                {formData.location_type === 'online' && (
                                    <>
                                        <div className="form-group">
                                            <label>Platform</label>
                                            <select className="form-input" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} disabled={isViewingReadOnly}>
                                                <option value="">Select platform...</option>
                                                {PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                                            </select>
                                        </div>
                                        <div className="form-group">
                                            <label>Meeting Link</label>
                                            <input type="url" className="form-input" value={formData.meeting_link} onChange={e => setFormData({...formData, meeting_link: e.target.value})} placeholder="https://meet.google.com/..." disabled={isViewingReadOnly} />
                                            {formData.meeting_link && !isViewingReadOnly && (
                                                <a href={formData.meeting_link} target="_blank" rel="noreferrer" style={{ fontSize: '11px', color: 'var(--ubv-brand-gradient-start)', marginTop: '4px' }}>
                                                    Open link to test
                                                </a>
                                            )}
                                        </div>
                                        <div className="form-group">
                                            <label>Access Notes (optional)</label>
                                            <textarea className="form-input" rows={2} value={formData.meeting_notes} onChange={e => setFormData({...formData, meeting_notes: e.target.value})} placeholder="Meeting ID, passcode, dial-in number" disabled={isViewingReadOnly} />
                                        </div>
                                    </>
                                )}

                                <div className="form-group">
                                    <label>Description</label>
                                    <textarea className="form-input" rows={2} value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} disabled={isViewingReadOnly} />
                                </div>

                                <div className="form-group">
                                    <label>Attendees ({formData.attendees.length} selected)</label>
                                    {roster.length === 0 ? (
                                        <div className="marker" style={{ fontSize: '12px', color: 'var(--ubv-warning)' }}>Team roster unavailable. Check that Autentico is running and AUTENTICO_ADMIN_TOKEN is configured.</div>
                                    ) : (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                                            {roster.map(u => (
                                                <button
                                                    key={u.id}
                                                    onClick={() => toggleAttendee(u.id)}
                                                    className={`badge ${formData.attendees.includes(u.id) ? 'success' : ''}`}
                                                    style={{ cursor: isViewingReadOnly ? 'not-allowed' : 'pointer', border: '1px solid var(--ubv-border)', opacity: isViewingReadOnly ? 0.5 : 1 }}
                                                    disabled={isViewingReadOnly}
                                                >
                                                    {u.name} ({u.dept})
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '16px', borderTop: '1px solid var(--ubv-border)', paddingTop: '16px', flexShrink: 0 }}>
                            <div>
                                {selectedEvent && <button className="outline-btn" onClick={() => handleExportICS(selectedEvent)} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Download size={16}/> Export .ics</button>}
                            </div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                {selectedEvent && !isViewingReadOnly && <button className="outline-btn" onClick={handleDelete} style={{ color: 'var(--ubv-danger)', borderColor: 'var(--ubv-danger)' }}>Delete</button>}
                                <button className="outline-btn" onClick={() => setIsModalOpen(false)}>Close</button>
                                {!isViewingReadOnly && <button className="action-btn" onClick={handleSave}>Save</button>}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}