import type {
  AppSettings,
  BodyMeasurement,
  Client,
  ClientSessionType,
  LoggedExercise,
  ScheduleEntry,
  WorkoutDraft,
  WorkoutLog,
} from '../types';
import { addDays, buildTimeSlots, getMonthPrefix, getShortMonthUk, getWeekDates, parseDateKey, timeToMinutes } from './dates';
import { newId } from '../db/database';

export type MeasurementField = 'weight' | 'chest' | 'belly' | 'waist' | 'hips' | 'thigh';

export const MEASUREMENT_FIELDS: { key: MeasurementField; label: string; unit: string }[] = [
  { key: 'weight', label: 'Вага', unit: 'кг' },
  { key: 'chest', label: 'Груди', unit: 'см' },
  { key: 'belly', label: 'Живіт', unit: 'см' },
  { key: 'waist', label: 'Талія', unit: 'см' },
  { key: 'hips', label: 'Бедра', unit: 'см' },
  { key: 'thigh', label: 'Стегно', unit: 'см' },
];

export interface MeasurementDelta {
  vsPrev: Partial<Record<MeasurementField, number>>;
  vsFirst: Partial<Record<MeasurementField, number>>;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Given measurements sorted newest -> oldest, computes delta vs previous and vs earliest entry
 * for each measurement entry (by id).
 */
export function computeMeasurementDeltas(
  sortedNewestFirst: BodyMeasurement[]
): Record<string, MeasurementDelta> {
  const result: Record<string, MeasurementDelta> = {};
  if (sortedNewestFirst.length === 0) return result;

  const oldest = sortedNewestFirst[sortedNewestFirst.length - 1];

  for (let i = 0; i < sortedNewestFirst.length; i++) {
    const current = sortedNewestFirst[i];
    const prev = i < sortedNewestFirst.length - 1 ? sortedNewestFirst[i + 1] : undefined;
    const vsPrev: Partial<Record<MeasurementField, number>> = {};
    const vsFirst: Partial<Record<MeasurementField, number>> = {};

    for (const { key } of MEASUREMENT_FIELDS) {
      const curVal = current[key];
      if (typeof curVal !== 'number') continue;

      // Walk older entries to find the closest previous entry that actually has this field
      if (prev) {
        for (let j = i + 1; j < sortedNewestFirst.length; j++) {
          const prevVal = sortedNewestFirst[j][key];
          if (typeof prevVal === 'number') {
            vsPrev[key] = round1(curVal - prevVal);
            break;
          }
        }
      }

      // Find the earliest entry that has this field
      for (let j = sortedNewestFirst.length - 1; j > i; j--) {
        const firstVal = sortedNewestFirst[j][key];
        if (typeof firstVal === 'number') {
          vsFirst[key] = round1(curVal - firstVal);
          break;
        }
      }
      if (i === sortedNewestFirst.length - 1 && typeof oldest[key] === 'number') {
        // Earliest entry has no prior delta
      }
    }

    result[current.id] = { vsPrev, vsFirst };
  }

  return result;
}

export interface DayProgress {
  completedCount: number;
  totalActiveCount: number;
  pendingPlanned: ScheduleEntry[];
  completedPaidIncome: number;
}

/** Counts only client sessions (excludes personal/self and cancelled/rescheduled). */
export function getDayProgress(entriesForDay: ScheduleEntry[]): DayProgress {
  const clientSessions = entriesForDay.filter((e) => e.ownerType === 'client');
  const activeSessions = clientSessions.filter(
    (e) => e.status === 'planned' || e.status === 'completed'
  );
  const completed = activeSessions.filter((e) => e.status === 'completed');
  const pendingPlanned = activeSessions.filter((e) => e.status === 'planned');
  const completedPaidIncome = completed
    .filter((e) => e.isPaid)
    .reduce((sum, e) => sum + (Number(e.price) || 0), 0);

  return {
    completedCount: completed.length,
    totalActiveCount: activeSessions.length,
    pendingPlanned,
    completedPaidIncome,
  };
}

export interface FinanceSummary {
  actualIncome: number;
  potentialIncome: number;
  debtIncome: number;
  completedCount: number;
  plannedCount: number;
  averageCheck: number;
  unpaidCompleted: ScheduleEntry[];
}

export function computeFinanceSummary(entries: ScheduleEntry[]): FinanceSummary {
  const clientEntries = entries.filter((e) => e.ownerType === 'client');
  let actualIncome = 0;
  let potentialIncome = 0;
  let debtIncome = 0;
  let completedCount = 0;
  let paidCompletedCount = 0;
  let plannedCount = 0;
  const unpaidCompleted: ScheduleEntry[] = [];

  for (const entry of clientEntries) {
    if (entry.status === 'cancelled' || entry.status === 'rescheduled') continue;
    const price = Number(entry.price) || 0;

    if (entry.status === 'completed') {
      completedCount += 1;
      potentialIncome += price;
      if (entry.isPaid) {
        actualIncome += price;
        paidCompletedCount += 1;
      } else {
        debtIncome += price;
        unpaidCompleted.push(entry);
      }
    } else if (entry.status === 'planned') {
      plannedCount += 1;
      potentialIncome += price;
    }
  }

  const averageCheck =
    paidCompletedCount > 0 ? Math.round(actualIncome / paidCompletedCount) : 0;

  return {
    actualIncome,
    potentialIncome,
    debtIncome,
    completedCount,
    plannedCount,
    averageCheck,
    unpaidCompleted,
  };
}

export interface RevenueBucket {
  label: string;
  amount: number;
  isCurrent?: boolean;
}

export function computeSixMonthRevenue(
  entries: ScheduleEntry[],
  anchorYear: number,
  anchorMonth0: number
): RevenueBucket[] {
  const buckets: RevenueBucket[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(anchorYear, anchorMonth0 - offset, 1);
    const y = d.getFullYear();
    const m0 = d.getMonth();
    const prefix = getMonthPrefix(y, m0);
    const amount = entries
      .filter(
        (e) =>
          e.ownerType === 'client' &&
          e.status === 'completed' &&
          e.isPaid &&
          e.date.startsWith(prefix)
      )
      .reduce((sum, e) => sum + (Number(e.price) || 0), 0);

    buckets.push({
      label: getShortMonthUk(m0),
      amount,
      isCurrent: offset === 0,
    });
  }
  return buckets;
}

export function computeWeekDailyRevenue(
  entries: ScheduleEntry[],
  anchorDateKey: string
): RevenueBucket[] {
  const week = getWeekDates(anchorDateKey);
  const shortDays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'];
  return week.map((dateKey, idx) => {
    const amount = entries
      .filter(
        (e) =>
          e.ownerType === 'client' &&
          e.status === 'completed' &&
          e.isPaid &&
          e.date === dateKey
      )
      .reduce((sum, e) => sum + (Number(e.price) || 0), 0);
    return {
      label: shortDays[idx],
      amount,
      isCurrent: dateKey === anchorDateKey,
    };
  });
}

/**
 * Builds chart buckets for a custom [startDate, endDate] range:
 * daily buckets if range <= 14 days, otherwise monthly buckets across the range.
 */
export function computeCustomRangeRevenue(
  entries: ScheduleEntry[],
  startDate: string,
  endDate: string
): RevenueBucket[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const startObj = parseDateKey(startDate);
  const endObj = parseDateKey(endDate);
  const diffDays = Math.round((endObj.getTime() - startObj.getTime()) / 86_400_000) + 1;

  const paidCompleted = entries.filter(
    (e) =>
      e.ownerType === 'client' &&
      e.status === 'completed' &&
      e.isPaid &&
      e.date >= startDate &&
      e.date <= endDate
  );

  if (diffDays <= 14) {
    const buckets: RevenueBucket[] = [];
    for (let i = 0; i < diffDays; i++) {
      const dKey = addDays(startDate, i);
      const dayNum = dKey.slice(8, 10);
      const amount = paidCompleted
        .filter((e) => e.date === dKey)
        .reduce((sum, e) => sum + (Number(e.price) || 0), 0);
      buckets.push({
        label: dayNum,
        amount,
        isCurrent: i === diffDays - 1,
      });
    }
    return buckets;
  }

  // Monthly buckets from start month to end month (capped at 12 months)
  const buckets: RevenueBucket[] = [];
  let cursor = new Date(startObj.getFullYear(), startObj.getMonth(), 1);
  const endMonthStart = new Date(endObj.getFullYear(), endObj.getMonth(), 1);
  while (cursor <= endMonthStart && buckets.length < 12) {
    const prefix = getMonthPrefix(cursor.getFullYear(), cursor.getMonth());
    const amount = paidCompleted
      .filter((e) => e.date.startsWith(prefix))
      .reduce((sum, e) => sum + (Number(e.price) || 0), 0);
    buckets.push({
      label: getShortMonthUk(cursor.getMonth()),
      amount,
      isCurrent:
        cursor.getFullYear() === endMonthStart.getFullYear() &&
        cursor.getMonth() === endMonthStart.getMonth(),
    });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return buckets;
}

export interface ClientRevenueRow {
  key: string;
  label: string;
  amount: number;
  sessionsCount: number;
}

export function computeClientRevenueBreakdown(
  entries: ScheduleEntry[],
  clientsById: Record<string, Client>
): ClientRevenueRow[] {
  const map = new Map<string, ClientRevenueRow>();
  for (const e of entries) {
    if (e.ownerType !== 'client' || e.status !== 'completed' || !e.isPaid) continue;
    const price = Number(e.price) || 0;
    if (price <= 0) continue;

    let key: string;
    let label: string;
    if (e.sessionType === 'strength' && e.clientIds.length === 0) {
      key = '__strength__';
      label = e.title?.trim() || 'Силове (групове)';
    } else {
      const sortedIds = [...e.clientIds].sort();
      key = sortedIds.join('|') || 'unknown';
      label =
        sortedIds.length > 0
          ? sortedIds.map((id) => clientsById[id]?.name ?? 'Видалений клієнт').join(' + ')
          : e.title?.trim() || 'Групове тренування';
    }

    const existing = map.get(key);
    if (existing) {
      existing.amount += price;
      existing.sessionsCount += 1;
    } else {
      map.set(key, { key, label, amount: price, sessionsCount: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export interface SessionTypeStat {
  type: ClientSessionType;
  completedCount: number;
  plannedCount: number;
  income: number;
}

export function computeSessionTypeStats(entries: ScheduleEntry[]): SessionTypeStat[] {
  const map: Record<ClientSessionType, SessionTypeStat> = {
    personal: { type: 'personal', completedCount: 0, plannedCount: 0, income: 0 },
    split: { type: 'split', completedCount: 0, plannedCount: 0, income: 0 },
    trio: { type: 'trio', completedCount: 0, plannedCount: 0, income: 0 },
    strength: { type: 'strength', completedCount: 0, plannedCount: 0, income: 0 },
  };

  for (const e of entries) {
    if (e.ownerType !== 'client' || e.sessionType === 'self') continue;
    if (e.status === 'cancelled' || e.status === 'rescheduled') continue;
    const bucket = map[e.sessionType];
    if (!bucket) continue;

    if (e.status === 'completed') {
      bucket.completedCount += 1;
      if (e.isPaid) bucket.income += Number(e.price) || 0;
    } else if (e.status === 'planned') {
      bucket.plannedCount += 1;
    }
  }

  return [map.personal, map.split, map.trio, map.strength];
}

export function getDefaultSessionPrice(
  sessionType: ClientSessionType,
  settings: AppSettings
): number {
  return Math.max(0, Number(settings.sessionPrices?.[sessionType]) || 0);
}

export function getSessionDisplayName(
  entry: ScheduleEntry,
  clientsById: Record<string, Client>
): string {
  if (entry.ownerType === 'self') {
    return entry.title?.trim() || 'Особисте тренування';
  }
  if (entry.sessionType === 'strength') {
    if (entry.clientIds.length > 0) {
      return `${entry.title?.trim() || 'Силове'}: ${getClientsDisplayName(entry.clientIds, clientsById)}`;
    }
    return entry.title?.trim() || 'Силове (групове)';
  }
  return getClientsDisplayName(entry.clientIds, clientsById);
}

export function normalizeExerciseName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface ExerciseHint {
  date: string;
  weight: number;
  reps: number;
  setsCount: number;
}

/**
 * Finds the most recent prior logged performance for the given exercise & owner
 * (strictly excluding currentLogId so typing today doesn't echo itself).
 */
export function findPreviousExerciseHint(
  allLogs: WorkoutLog[],
  exerciseName: string,
  ownerType: 'client' | 'self',
  clientId: string | null,
  currentLogId?: string,
  beforeOrOnDate?: string
): ExerciseHint | null {
  const target = normalizeExerciseName(exerciseName);
  if (!target) return null;

  const matchingLogs = allLogs
    .filter((log) => {
      if (log.id === currentLogId) return false;
      if (log.ownerType !== ownerType) return false;
      if (ownerType === 'client' && log.clientId !== clientId) return false;
      if (beforeOrOnDate && log.date > beforeOrOnDate) return false;
      return log.exercises.some(
        (ex) => normalizeExerciseName(ex.name) === target && ex.sets.length > 0
      );
    })
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  if (matchingLogs.length === 0) return null;

  const latestLog = matchingLogs[0];
  const ex = latestLog.exercises.find(
    (item) => normalizeExerciseName(item.name) === target && item.sets.length > 0
  );
  if (!ex || ex.sets.length === 0) return null;

  // Pick top set (heaviest weight, tie-breaking by higher reps)
  let best = ex.sets[0];
  for (const s of ex.sets) {
    if (s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)) {
      best = s;
    }
  }

  return {
    date: latestLog.date,
    weight: best.weight,
    reps: best.reps,
    setsCount: ex.sets.length,
  };
}

export interface ExerciseHistoryPoint {
  date: string;
  maxWeight: number;
  bestSetReps: number;
  sets: { weight: number; reps: number; comment?: string }[];
}

export function computeExerciseHistory(
  logs: WorkoutLog[],
  exerciseName: string
): ExerciseHistoryPoint[] {
  const target = normalizeExerciseName(exerciseName);
  if (!target) return [];

  const points: ExerciseHistoryPoint[] = [];
  for (const log of logs) {
    const matched = log.exercises.filter(
      (ex) => normalizeExerciseName(ex.name) === target && ex.sets.length > 0
    );
    if (matched.length === 0) continue;

    const allSets = matched.flatMap((m) => m.sets);
    let best = allSets[0];
    for (const s of allSets) {
      if (s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)) {
        best = s;
      }
    }
    points.push({
      date: log.date,
      maxWeight: best.weight,
      bestSetReps: best.reps,
      sets: allSets.map(({ weight, reps, comment }) => ({ weight, reps, comment })),
    });
  }

  return points.sort((a, b) => a.date.localeCompare(b.date));
}

export interface PersonalRecord {
  exerciseName: string;
  maxWeight: number;
  reps: number;
  date: string;
}

export function computePersonalRecords(selfLogs: WorkoutLog[]): PersonalRecord[] {
  const map = new Map<string, PersonalRecord>();
  for (const log of selfLogs) {
    if (log.ownerType !== 'self') continue;
    for (const ex of log.exercises) {
      const key = normalizeExerciseName(ex.name);
      if (!key) continue;
      for (const s of ex.sets) {
        const cur = map.get(key);
        if (
          !cur ||
          s.weight > cur.maxWeight ||
          (s.weight === cur.maxWeight && s.reps > cur.reps)
        ) {
          map.set(key, {
            exerciseName: ex.name.trim(),
            maxWeight: s.weight,
            reps: s.reps,
            date: log.date,
          });
        }
      }
    }
  }
  return [...map.values()].sort((a, b) => b.maxWeight - a.maxWeight);
}

export function draftToLoggedExercises(draft: WorkoutDraft): LoggedExercise[] {
  return draft.exercises.map((item) => {
    const count = Math.max(1, Math.min(20, Math.round(item.plannedSets || 1)));
    const sets = Array.from({ length: count }, (_, idx) => ({
      id: newId(),
      weight: item.targetWeight ?? 0,
      reps: item.targetReps ?? 10,
      comment: idx === 0 && item.instructions ? item.instructions : undefined,
    }));
    return {
      id: newId(),
      name: item.name,
      sets,
    };
  });
}

export function getMonthBoundaries(year: number, monthIndex0: number): {
  start: string;
  end: string;
} {
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  const prefix = getMonthPrefix(year, monthIndex0);
  return {
    start: `${prefix}-01`,
    end: `${prefix}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function countWorkoutsInMonth(logs: WorkoutLog[], year: number, monthIndex0: number): number {
  const prefix = getMonthPrefix(year, monthIndex0);
  return logs.filter((l) => l.date.startsWith(prefix)).length;
}

export function formatMoney(amount: number, currency = 'грн'): string {
  const formatted = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} ${currency}`;
}

export function getClientsDisplayName(
  clientIds: string[],
  clientsById: Record<string, Client>
): string {
  if (clientIds.length === 0) return 'Без клієнта';
  return clientIds.map((id) => clientsById[id]?.name ?? 'Клієнт').join(' + ');
}

export function isSameDayOrBefore(a: string, b: string): boolean {
  return parseDateKey(a).getTime() <= parseDateKey(b).getTime();
}

export const CLIENT_BOOKING_MIN_TIME = '07:00';
export const CLIENT_BOOKING_MAX_TIME = '19:00';
export const CLIENT_BOOKING_HOURS = buildTimeSlots(
  CLIENT_BOOKING_MIN_TIME,
  CLIENT_BOOKING_MAX_TIME,
  60
);

/** Returns true when startTime is within [07:00, 19:00] inclusive. */
export function isWithinClientBookingHours(startTime: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(startTime)) return false;
  const m = timeToMinutes(startTime);
  return (
    m >= timeToMinutes(CLIENT_BOOKING_MIN_TIME) &&
    m <= timeToMinutes(CLIENT_BOOKING_MAX_TIME)
  );
}

/**
 * Checks whether [startTime, endTime) overlaps any non-cancelled/non-rescheduled entry
 * on the same day (excluding excludeEntryId when editing).
 */
export function findOverlappingSession(
  entriesForDate: ScheduleEntry[],
  startTime: string,
  endTime: string,
  excludeEntryId?: string
): ScheduleEntry | null {
  const targetStart = timeToMinutes(startTime);
  const targetEnd = timeToMinutes(endTime);
  if (targetEnd <= targetStart) return null;

  for (const e of entriesForDate) {
    if (e.id === excludeEntryId) continue;
    if (e.status === 'cancelled' || e.status === 'rescheduled') continue;
    const eStart = timeToMinutes(e.startTime);
    const eEnd = timeToMinutes(e.endTime);
    if (targetStart < eEnd && eStart < targetEnd) {
      return e;
    }
  }
  return null;
}

/**
 * Returns unoccupied 60-minute hourly start slots in 07:00..19:00 for a given day.
 * Cancelled/rescheduled entries and excludeEntryId (when editing) do not block a slot.
 */
export function getAvailableBookingHours(
  entriesForDate: ScheduleEntry[],
  excludeEntryId?: string
): string[] {
  return CLIENT_BOOKING_HOURS.filter((slot) => {
    const end = `${String(Math.floor((timeToMinutes(slot) + 60) / 60)).padStart(2, '0')}:00`;
    return !findOverlappingSession(entriesForDate, slot, end, excludeEntryId);
  });
}
