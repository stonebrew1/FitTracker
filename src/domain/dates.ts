const UK_DAYS_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
const UK_DAYS_FULL = [
  'понеділок',
  'вівторок',
  'середа',
  'четвер',
  "п'ятниця",
  'субота',
  'неділя',
];
const UK_MONTHS_GEN = [
  'січня',
  'лютого',
  'березня',
  'квітня',
  'травня',
  'червня',
  'липня',
  'серпня',
  'вересня',
  'жовтня',
  'листопада',
  'грудня',
];
const UK_MONTHS_NOM = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
];
const UK_MONTHS_SHORT = [
  'січ',
  'лют',
  'бер',
  'кві',
  'тра',
  'чер',
  'лип',
  'сер',
  'вер',
  'жов',
  'лис',
  'гру',
];

export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

/** Returns Monday (index 0) .. Sunday (index 6) for the week containing dateKey. */
export function getWeekDates(dateKey: string): string[] {
  const d = parseDateKey(dateKey);
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(d);
  monday.setDate(d.getDate() + offsetToMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    return toDateKey(day);
  });
}

export function getDayIndexMon0(dateKey: string): number {
  const jsDay = parseDateKey(dateKey).getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function getShortWeekday(dateKey: string): string {
  return UK_DAYS_SHORT[getDayIndexMon0(dateKey)];
}

export function formatFullDateUk(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const weekday = UK_DAYS_FULL[getDayIndexMon0(dateKey)];
  return `${weekday}, ${d.getDate()} ${UK_MONTHS_GEN[d.getMonth()]}`;
}

export function formatShortDateUk(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${d.getDate()} ${UK_MONTHS_SHORT[d.getMonth()]}`;
}

/** Formats YYYY-MM-DD as numeric DD-MM-YYYY (e.g. 18-12-2026). */
export function formatNumericDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${y}`;
}

export function formatMonthYearUk(year: number, monthIndex0: number): string {
  return `${UK_MONTHS_NOM[monthIndex0]} ${year}`;
}

export function getShortMonthUk(monthIndex0: number): string {
  return UK_MONTHS_SHORT[monthIndex0];
}

export function getMonthPrefix(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(hhmm: string, deltaMinutes: number): string {
  return minutesToTime(timeToMinutes(hhmm) + deltaMinutes);
}

export function buildTimeSlots(workStart: string, workEnd: string, stepMinutes: 30 | 60): string[] {
  const start = timeToMinutes(workStart);
  const end = timeToMinutes(workEnd);
  const slots: string[] = [];
  for (let m = start; m <= end; m += stepMinutes) {
    slots.push(minutesToTime(m));
  }
  return slots;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
