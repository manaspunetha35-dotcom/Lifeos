const REMINDER_KEY = 'lifeos_event_reminders_v1';
const FIRED_KEY = 'lifeos_event_reminders_fired_v1';

export type ReminderLeadMinutes = 0 | 5 | 10 | 15 | 30 | 60;

export function getEventReminders(): Record<string, ReminderLeadMinutes> {
  try {
    const raw = window.localStorage.getItem(REMINDER_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ReminderLeadMinutes>) : {};
  } catch {
    return {};
  }
}

export function setEventReminder(eventId: string, minutesBefore: ReminderLeadMinutes): void {
  try {
    const map = getEventReminders();
    if (minutesBefore === 0) {
      delete map[eventId];
    } else {
      map[eventId] = minutesBefore;
    }
    window.localStorage.setItem(REMINDER_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function hasReminderFired(eventId: string, date: string, startTime: string): boolean {
  try {
    const raw = window.localStorage.getItem(FIRED_KEY);
    const set: string[] = raw ? JSON.parse(raw) : [];
    return set.includes(`${eventId}|${date}|${startTime}`);
  } catch {
    return false;
  }
}

export function markReminderFired(eventId: string, date: string, startTime: string): void {
  try {
    const raw = window.localStorage.getItem(FIRED_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const token = `${eventId}|${date}|${startTime}`;
    if (!list.includes(token)) {
      window.localStorage.setItem(FIRED_KEY, JSON.stringify([token, ...list].slice(0, 200)));
    }
  } catch {
    // Ignore
  }
}
