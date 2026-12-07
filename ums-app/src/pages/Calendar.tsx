// Path: ums-app/src/pages/Calendar.tsx
// Purpose: Full Calendar with S3 sync, RBAC, drag-to-create, meeting details, hourly refresh, and ICS export.

import { useEffect, useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext } from 'react-router-dom';
import { listen } from '@tauri-apps/api/event';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { X, Download, RefreshCw, MapPin, Video, HelpCircle } from 'lucide-react';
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

const formatLocal = (d: Date) => {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function Calendar() {
    const { user } = useOutletContext<any>();
    const { toast } = useToast();
    const orgId = (user?.org || '').replace(/ /g, '_');
    const calendarRef = useRef<any>(null);

    const [events, setEvents] = useState<CalendarEvent[]>([]);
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

            if (roster.length === 0) {
                const rawRoster = await invoke<string>('fetch_autentico_users');
                setRoster(JSON.parse(rawRoster));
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
            if (!formData.location.trim()) {
                toast('Please pick a platform', 'error');
                return;
            }
            if (!formData.meeting_link.trim()) {
                toast('Meeting link is required for online meetings', 'error');
                return;
            }
        }

        if (selectedEvent) {
            const updated = events.map(e => e.id === selectedEvent.id ? {
                ...e,
                title: formData.title,
                description: formData.description,
                start_time: new Date(formData.start_time).toISOString(),
                end_time: new Date(formData.end_time).toISOString(),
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
                start_time: new Date(formData.start_time).toISOString(),
                end_time: new Date(formData.end_time).toISOString(),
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
            location: evt.location_type === 'online'
                ? `${evt.location} - ${evt.meeting_link}`
                : evt.location,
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

    const getDeptColor = (dept: string) => {
        switch(dept) {
            case 'Executive': return '#EB6F65';
            case 'Finance': return '#2BB673';
            case 'HR': return '#F5AB82';
            case 'Management': return '#4a3b6b';
            default: return '#a6a19a';
        }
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

    return (
        <div className="calendar-page" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
                <div>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>Calendar & Meetings</h1>
                    <p className="marker">Click a day, or drag a time range to schedule a meeting.</p>
                </div>
                <button className="icon-btn" onClick={() => fetchData(true)} disabled={isRefreshing} title="Refresh from cloud">
                    <RefreshCw size={16} className={isRefreshing ? 'spin' : ''} />
                </button>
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
                    events={events.map(e => ({
                        id: e.id,
                        title: e.title,
                        start: e.start_time,
                        end: e.end_time,
                        allDay: e.all_day,
                        backgroundColor: getDeptColor(e.dept),
                        borderColor: getDeptColor(e.dept),
                        textColor: '#ffffff',
                        extendedProps: { raw: e }
                    }))}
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
                        style={{
                            maxWidth: '640px',
                            width: '90vw',
                            maxHeight: '88vh',
                            display: 'flex',
                            flexDirection: 'column'
                        }}
                    >
                        <div className="modal-header">
                            <h2 className="modal-title">{selectedEvent ? 'Event Details' : 'New Event'}</h2>
                            <button className="modal-close" onClick={() => setIsModalOpen(false)}><X size={20} /></button>
                        </div>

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

                                {/* Location Type */}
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
                                                    flex: 1,
                                                    padding: '10px',
                                                    fontSize: '12px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '6px',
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
                                        <input
                                            type="text"
                                            className="form-input"
                                            value={formData.location}
                                            onChange={e => setFormData({...formData, location: e.target.value})}
                                            placeholder="e.g. Main Boardroom, VSC Mining HQ"
                                            disabled={isViewingReadOnly}
                                        />
                                    </div>
                                )}

                                {formData.location_type === 'online' && (
                                    <>
                                        <div className="form-group">
                                            <label>Platform</label>
                                            <select
                                                className="form-input"
                                                value={formData.location}
                                                onChange={e => setFormData({...formData, location: e.target.value})}
                                                disabled={isViewingReadOnly}
                                            >
                                                <option value="">Select platform...</option>
                                                {PLATFORMS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Meeting Link</label>
                                            <input
                                                type="url"
                                                className="form-input"
                                                value={formData.meeting_link}
                                                onChange={e => setFormData({...formData, meeting_link: e.target.value})}
                                                placeholder="https://meet.google.com/..."
                                                disabled={isViewingReadOnly}
                                            />
                                            {formData.meeting_link && !isViewingReadOnly && (
                                                <a
                                                    href={formData.meeting_link}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    style={{ fontSize: '11px', color: 'var(--ubv-brand-gradient-start)', marginTop: '4px' }}
                                                >
                                                    Open link to test
                                                </a>
                                            )}
                                        </div>

                                        <div className="form-group">
                                            <label>Access Notes (optional)</label>
                                            <textarea
                                                className="form-input"
                                                rows={2}
                                                value={formData.meeting_notes}
                                                onChange={e => setFormData({...formData, meeting_notes: e.target.value})}
                                                placeholder="Meeting ID, passcode, dial-in number"
                                                disabled={isViewingReadOnly}
                                            />
                                        </div>
                                    </>
                                )}

                                <div className="form-group">
                                    <label>Description</label>
                                    <textarea className="form-input" rows={2} value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} disabled={isViewingReadOnly} />
                                </div>

                                {/* Attendees */}
                                <div className="form-group">
                                    <label>Attendees ({formData.attendees.length} selected)</label>
                                    {roster.length === 0 ? (
                                        <div className="marker" style={{ fontSize: '12px', color: 'var(--ubv-warning)' }}>
                                            Could not load team roster. Check that Autentico is running.
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                                            {roster.map(u => (
                                                <button
                                                    key={u.id}
                                                    onClick={() => toggleAttendee(u.id)}
                                                    className={`badge ${formData.attendees.includes(u.id) ? 'success' : ''}`}
                                                    style={{
                                                        cursor: isViewingReadOnly ? 'not-allowed' : 'pointer',
                                                        border: '1px solid var(--ubv-border)',
                                                        opacity: isViewingReadOnly ? 0.5 : 1
                                                    }}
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