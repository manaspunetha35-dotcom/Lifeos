import React, { useEffect, useMemo, useState } from 'react';
import { Bell, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLifeOS } from '../context/LifeOSContext';
import { Modal } from '../components/Modal';
import type { CalendarEventItem } from '../types/lifeos';
import { formatReadableDate, getOffsetDateIso, getTodayIso } from '../lib/dates';
import {
  getEventReminders,
  hasReminderFired,
  markReminderFired,
  setEventReminder,
  type ReminderLeadMinutes,
} from '../lib/eventReminders';

export const CalendarView: React.FC = () => {
  const { events, tasks, goals, timezone, addEvent, updateEvent, deleteEvent, showToast } = useLifeOS();
  const todayIso = getTodayIso(timezone);
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [selectedIso, setSelectedIso] = useState(todayIso);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEventItem | null>(null);

  const [reminders, setReminders] = useState<Record<string, ReminderLeadMinutes>>(() => getEventReminders());

  const [form, setForm] = useState({
    title: '',
    date: todayIso,
    startTime: '09:00',
    endTime: '10:00',
    category: 'Focus',
    description: '',
    linkedTaskId: '',
    linkedGoalId: '',
    reminderMinutes: 15 as ReminderLeadMinutes,
  });

  useEffect(() => {
    const checkReminders = () => {
      const map = getEventReminders();
      const now = new Date();
      for (const ev of events) {
        const lead = map[ev.id];
        if (!lead) continue;
        if (hasReminderFired(ev.id, ev.date, ev.startTime)) continue;
        const [y, m, d] = ev.date.split('-').map(Number);
        const [hh, mm] = ev.startTime.split(':').map(Number);
        if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) continue;
        const startMs = new Date(y, m - 1, d, hh, mm).getTime();
        const diffMin = (startMs - now.getTime()) / 60_000;
        if (diffMin <= lead && diffMin >= -5) {
          markReminderFired(ev.id, ev.date, ev.startTime);
          showToast(`Reminder: "${ev.title}" starts at ${ev.startTime}.`, 'info');
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification(`LifeOS Event Reminder`, { body: `${ev.title} at ${ev.startTime}` });
            } catch {
              // Ignore
            }
          }
        }
      }
    };
    checkReminders();
    const id = window.setInterval(checkReminders, 30_000);
    return () => window.clearInterval(id);
  }, [events, showToast]);

  const [curYear, curMonth] = selectedIso.split('-').map(Number);

  const monthCells = useMemo(() => {
    const first = new Date(Date.UTC(curYear, curMonth - 1, 1));
    const startOffset = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(curYear, curMonth, 0)).getUTCDate();
    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) cells.push({ iso: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ iso, day: d });
    }
    return cells;
  }, [curMonth, curYear]);

  const weekDates = useMemo(() => {
    const [y, m, d] = selectedIso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dow = dt.getUTCDay();
    return Array.from({ length: 7 }, (_, i) => {
      const x = new Date(Date.UTC(y, m - 1, d - dow + i));
      return x.toISOString().slice(0, 10);
    });
  }, [selectedIso]);

  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(curYear, curMonth - 1, 1)));

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      const next = new Date(Date.UTC(curYear, curMonth - 1 + dir, 1));
      setSelectedIso(next.toISOString().slice(0, 10));
    } else if (viewMode === 'week') {
      const [y, m, d] = selectedIso.split('-').map(Number);
      setSelectedIso(new Date(Date.UTC(y, m - 1, d + dir * 7)).toISOString().slice(0, 10));
    } else {
      const [y, m, d] = selectedIso.split('-').map(Number);
      setSelectedIso(new Date(Date.UTC(y, m - 1, d + dir)).toISOString().slice(0, 10));
    }
  };

  const openCreate = (dateIso = selectedIso) => {
    setEditing(null);
    setForm({
      title: '',
      date: dateIso,
      startTime: '09:00',
      endTime: '10:00',
      category: 'Focus',
      description: '',
      linkedTaskId: '',
      linkedGoalId: '',
      reminderMinutes: 15,
    });
    setModalOpen(true);
  };

  const openEdit = (e: CalendarEventItem) => {
    setEditing(e);
    setForm({
      title: e.title,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      category: e.category,
      description: e.description || '',
      linkedTaskId: e.linkedTaskId || '',
      linkedGoalId: e.linkedGoalId || '',
      reminderMinutes: reminders[e.id] ?? 0,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const { reminderMinutes, ...eventPayload } = form;
    try {
      if (editing) {
        await updateEvent(editing.id, eventPayload);
        setEventReminder(editing.id, reminderMinutes);
        setReminders(getEventReminders());
        showToast('Event updated.', 'success');
      } else {
        const newId = await addEvent(eventPayload);
        setEventReminder(newId, reminderMinutes);
        setReminders(getEventReminders());
        showToast('Event created.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save event.', 'error');
    }
  };

  const selectedDayEvents = events
    .filter((e) => e.date === selectedIso)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const selectedDayTasks = tasks.filter((t) => t.dueDate === selectedIso);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
            {viewMode === 'day' ? formatReadableDate(selectedIso) : monthLabel}
          </h2>
          <div className="flex items-center gap-1">
            <button onClick={() => shiftPeriod(-1)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white" aria-label="Previous">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={() => setSelectedIso(getOffsetDateIso(0, timezone))} className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-white/[0.08] hover:text-white">
              Today
            </button>
            <button onClick={() => shiftPeriod(1)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white" aria-label="Next">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1">
            {(['month', 'week', 'day'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition ${
                  viewMode === m
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-indigo-500/30 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            onClick={() => openCreate(selectedIso)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-400 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            New event
          </button>
        </div>
      </div>

      {viewMode === 'month' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-4 lg:col-span-8">
            <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500 mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((cell, i) => {
                if (!cell.iso) return <div key={`empty-${i}`} className="h-16 sm:h-20" />;
                const evCount = events.filter((e) => e.date === cell.iso).length;
                const taskCount = tasks.filter((t) => t.dueDate === cell.iso && !t.completed).length;
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedIso;
                return (
                  <button
                    key={cell.iso}
                    onClick={() => setSelectedIso(cell.iso!)}
                    className={`flex h-16 sm:h-20 flex-col items-start justify-between rounded-xl border p-2 text-left transition ${
                      isSelected
                        ? 'border-indigo-400 bg-indigo-500/15'
                        : isToday
                        ? 'border-sky-400/40 bg-sky-500/[0.06]'
                        : 'border-slate-200/70 dark:border-white/[0.06] hover:bg-white/[0.04]'
                    }`}
                  >
                    <span className="font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                      {cell.day}
                    </span>
                    <div className="text-[10px] font-mono tabular-nums text-slate-400 space-y-0.5 truncate w-full">
                      {evCount > 0 && <p className="text-sky-400 truncate">{evCount} ev</p>}
                      {taskCount > 0 && <p className="text-indigo-300 truncate">{taskCount} task</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {formatReadableDate(selectedIso)}
              </h3>
              <button onClick={() => openCreate(selectedIso)} className="text-xs text-indigo-400 hover:underline">
                + Add
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-medium text-slate-400 mb-2">Events ({selectedDayEvents.length})</p>
                {selectedDayEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">No events on this day.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedDayEvents.map((e) => (
                      <div key={e.id} className="rounded-xl border border-slate-200/70 dark:border-white/[0.08] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-slate-900 dark:text-white">{e.title}</p>
                            <p className="font-mono text-xs text-sky-400 tabular-nums">{e.startTime} – {e.endTime}</p>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                              <span>{e.category}</span>
                              {reminders[e.id] && (
                                <span className="inline-flex items-center gap-1 text-cyan-400">
                                  <Bell className="h-3 w-3" /> {reminders[e.id]}m before
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => openEdit(e)} className="p-1 text-slate-400 hover:text-white"><Pencil className="h-3.5 w-3.5" /></button>
                            <button onClick={() => void deleteEvent(e.id)} className="p-1 text-slate-400 hover:text-rose-400"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="border-t border-slate-200/70 dark:border-white/[0.06] pt-3">
                <p className="text-xs font-medium text-slate-400 mb-2">Due Tasks ({selectedDayTasks.length})</p>
                {selectedDayTasks.length === 0 ? (
                  <p className="text-xs text-slate-500">No tasks due this day.</p>
                ) : (
                  <div className="space-y-1.5">
                    {selectedDayTasks.map((t) => (
                      <p key={t.id} className={`text-xs ${t.completed ? 'text-slate-500 line-through' : 'text-slate-300'}`}>
                        • {t.title} ({t.priority})
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {weekDates.map((iso) => {
            const dEvents = events.filter((e) => e.date === iso).sort((a, b) => a.startTime.localeCompare(b.startTime));
            const dTasks = tasks.filter((t) => t.dueDate === iso);
            const label = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
              new Date(`${iso}T12:00:00Z`)
            );
            return (
              <div key={iso} className="glass-panel rounded-2xl p-3.5 space-y-2.5 min-h-[200px]">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-xs font-medium text-slate-400">{label}</span>
                  <span className={`font-mono text-xs tabular-nums ${iso === todayIso ? 'text-sky-400 font-semibold' : 'text-slate-300'}`}>
                    {iso.slice(8)}
                  </span>
                </div>
                {dEvents.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => openEdit(e)}
                    className="block w-full rounded-lg bg-sky-500/10 p-2 text-left text-xs hover:bg-sky-500/20"
                  >
                    <p className="font-mono text-[10px] text-sky-400">{e.startTime}</p>
                    <p className="truncate font-medium text-slate-100">{e.title}</p>
                  </button>
                ))}
                {dTasks.map((t) => (
                  <p key={t.id} className="truncate text-xs text-indigo-300">
                    • {t.title}
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'day' && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-lg font-semibold text-white">
            Schedule for {formatReadableDate(selectedIso)}
          </h3>
          {selectedDayEvents.length === 0 && selectedDayTasks.length === 0 ? (
            <p className="text-sm text-slate-500">Nothing scheduled for this day yet.</p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {selectedDayEvents.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="font-mono text-xs text-sky-400 tabular-nums">
                      {e.startTime} – {e.endTime} · {e.category}
                    </p>
                    <p className="text-sm font-medium text-white">{e.title}</p>
                    {e.description && <p className="text-xs text-slate-400 mt-0.5">{e.description}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(e)} className="p-1.5 text-slate-400 hover:text-white"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => void deleteEvent(e.id)} className="p-1.5 text-slate-400 hover:text-rose-400"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
              {selectedDayTasks.map((t) => (
                <div key={t.id} className="py-3">
                  <p className="text-xs text-indigo-300">Task · {t.priority} priority</p>
                  <p className={`text-sm ${t.completed ? 'text-slate-500 line-through' : 'text-white'}`}>{t.title}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit event' : 'Create event'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Event title</label>
            <input type="text" required autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Date</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="glass-input w-full rounded-xl px-3 py-2.5 text-xs font-mono" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Start</label>
              <input type="time" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className="glass-input w-full rounded-xl px-3 py-2.5 text-xs font-mono" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">End</label>
              <input type="time" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className="glass-input w-full rounded-xl px-3 py-2.5 text-xs font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
              <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Reminder</label>
              <select
                value={form.reminderMinutes}
                onChange={(e) =>
                  setForm({ ...form, reminderMinutes: Number(e.target.value) as ReminderLeadMinutes })
                }
                className="glass-input w-full rounded-xl px-3 py-2.5 text-xs"
              >
                <option value={0} className="bg-[#0d1326]">No reminder</option>
                <option value={5} className="bg-[#0d1326]">5 minutes before</option>
                <option value={10} className="bg-[#0d1326]">10 minutes before</option>
                <option value={15} className="bg-[#0d1326]">15 minutes before</option>
                <option value={30} className="bg-[#0d1326]">30 minutes before</option>
                <option value={60} className="bg-[#0d1326]">1 hour before</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Link task (optional)</label>
              <select value={form.linkedTaskId} onChange={(e) => setForm({ ...form, linkedTaskId: e.target.value })} className="glass-input w-full rounded-xl px-3 py-2.5 text-xs">
                <option value="" className="bg-[#0d1326]">None</option>
                {tasks.map((t) => <option key={t.id} value={t.id} className="bg-[#0d1326]">{t.title}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Link goal (optional)</label>
              <select value={form.linkedGoalId} onChange={(e) => setForm({ ...form, linkedGoalId: e.target.value })} className="glass-input w-full rounded-xl px-3 py-2.5 text-xs">
                <option value="" className="bg-[#0d1326]">None</option>
                {goals.map((g) => <option key={g.id} value={g.id} className="bg-[#0d1326]">{g.title}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300">Cancel</button>
            <button type="submit" className="rounded-xl bg-indigo-500 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-400">
              {editing ? 'Save changes' : 'Create event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
