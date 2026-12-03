// Path: ums-app/src/pages/Calendar.tsx
// Purpose: Full Calendar implementation with S3 sync, RBAC, and ICS export.

import { useEffect, useState, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useOutletContext } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { X, Download } from 'lucide-react';
import { createEvent } from 'ics';
import { useToast } from '../context/ToastContext';

interface CalendarEvent {
    id: string;
    title: string;
    description: string;
    start_time: string;
    end_time: string;
    all_day: boolean;
    location: string;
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

export default function Calendar() {
    const { user } = useOutletContext<any>();
    const { toast } = useToast();
    const orgId = (user?.org || '').replace(/ /g, '_');
    const calendarRef = useRef<any>(null);

    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [roster, setRoster] = useState<RosterUser[]>([]);
    const [loading, setLoading] = useState(true);

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
    const [formData, setFormData] = useState({
        title: '', description: '', location: '', dept: 'Executive', 
        start_time: '', end_time: '', all_day: false, attendees: [] as string[]
    });

    useEffect(() => {
        const fetchData = async () => {
            try {
                const rawCal = await invoke<string>('read_calendar', { orgId });
                setEvents(JSON.parse(rawCal).events || []);

                const rawRoster = await invoke<string>('fetch_autentico_users');
                setRoster(JSON.parse(rawRoster));
            } catch (err) {
                console.error(err);
                toast('Failed to load calendar', 'error');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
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

    const handleDateClick = (info: any) => {
        setSelectedEvent(null);
        setFormData({
            title: '', description: '', location: '', dept: 'Executive',
            start_time: info.dateStr + 'T09:00', end_time: info.dateStr + 'T10:00', all_day: false, attendees: []
        });
        setIsModalOpen(true);
    };

    const handleEventClick = (info: any) => {
        const raw = info.event.extendedProps.raw as CalendarEvent;
        setSelectedEvent(raw);
        setFormData({
            title: raw.title, description: raw.description, location: raw.location, dept: raw.dept,
            start_time: raw.start_time.slice(0, 16), end_time: raw.end_time.slice(0, 16), all_day: raw.all_day, attendees: raw.attendees
        });
        setIsModalOpen(true);
    };

    const handleSave = async () => {
        if (!formData.title) { toast('Title is required', 'error'); return; }

        if (selectedEvent) {
            // Check if anything actually changed before wasting an API call
            const changed = 
                formData.title !== selectedEvent.title ||
                formData.description !== selectedEvent.description ||
                formData.location !== selectedEvent.location ||
                formData.dept !== selectedEvent.dept ||
                formData.start_time !== selectedEvent.start_time.slice(0, 16) ||
                formData.end_time !== selectedEvent.end_time.slice(0, 16) ||
                JSON.stringify(formData.attendees) !== JSON.stringify(selectedEvent.attendees);
            
            if (!changed) {
                setIsModalOpen(false);
                return;
            }

            const updated = events.map(e => e.id === selectedEvent.id ? {
                ...e,
                title: formData.title,
                description: formData.description,
                location: formData.location,
                dept: formData.dept,
                attendees: formData.attendees,
                start_time: new Date(formData.start_time).toISOString(),
                end_time: new Date(formData.end_time).toISOString(),
                // all_day is preserved from `e` (not overridden)
            } : e);
            await saveEvents(updated);
        } else {
            const newEvt: CalendarEvent = {
                id: `evt-${Date.now()}`,
                title: formData.title,
                description: formData.description,
                location: formData.location,
                dept: formData.dept,
                attendees: formData.attendees,
                start_time: new Date(formData.start_time).toISOString(),
                end_time: new Date(formData.end_time).toISOString(),
                created_by: user.id,
                recurrence: null,
                all_day: false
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
            location: evt.location,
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
            case 'Executive': return '#EB6F65'; // brand start
            case 'Finance': return '#2BB673';   // success green
            case 'HR': return '#F5AB82';        // warning peach
            case 'Management': return '#4a3b6b';// purple
            default: return '#a6a19a';          // muted text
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
                    <p className="marker">Manage company events and schedule meetings.</p>
                </div>
            </div>

            <div className="glass-panel" style={{ padding: '24px', flex: 1 }}>
                <FullCalendar
                    ref={calendarRef}
                    plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
                    initialView="dayGridMonth"
                    headerToolbar={{
                        left: 'prev,next today',
                        center: 'title',
                        right: 'dayGridMonth,timeGridWeek,listWeek'
                    }}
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
                    eventDrop={handleEventDrop}
                    eventResize={handleEventDrop}
                    dateClick={handleDateClick}
                    eventClick={handleEventClick}
                    height="100%"
                />
            </div>

            {isModalOpen && (
                <div className="modal-overlay open" onClick={() => setIsModalOpen(false)} style={{ zIndex: 99999 }}>
                    <div className="modal-content glass-panel" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                        <div className="modal-header">
                            <h2 className="modal-title">{selectedEvent ? 'Event Details' : 'New Event'}</h2>
                            <button className="modal-close" onClick={() => setIsModalOpen(false)}><X size={20} /></button>
                        </div>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '16px' }}>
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

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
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
                                    <label>Location</label>
                                    <input type="text" className="form-input" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} disabled={isViewingReadOnly} />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Description</label>
                                <textarea className="form-input" rows={2} value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} disabled={isViewingReadOnly} />
                            </div>

                            {/* Attendee Multi-Select */}
                            <div className="form-group">
                                <label>Attendees</label>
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
                            </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '24px', borderTop: '1px solid var(--ubv-border)', paddingTop: '16px' }}>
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