import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  BodyMeasurement,
  Client,
  DayCompletion,
  ExerciseCatalogItem,
  ScheduleEntry,
  WorkoutDraft,
  WorkoutLog,
} from '../types';

export const DEFAULT_SESSION_PRICES = {
  personal: 0,
  split: 0,
  trio: 0,
  strength: 0,
};

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  currency: 'грн',
  workStart: '07:00',
  workEnd: '19:00',
  slotStepMinutes: 60,
  pinEnabled: false,
  sessionPrices: { ...DEFAULT_SESSION_PRICES },
};

export class TrainerMeowDB extends Dexie {
  clients!: Table<Client, string>;
  measurements!: Table<BodyMeasurement, string>;
  scheduleEntries!: Table<ScheduleEntry, string>;
  workoutLogs!: Table<WorkoutLog, string>;
  workoutDrafts!: Table<WorkoutDraft, string>;
  dayCompletions!: Table<DayCompletion, string>;
  settings!: Table<AppSettings, 'default'>;
  exerciseCatalog!: Table<ExerciseCatalogItem, string>;

  constructor(name = 'trainer_meow_db') {
    super(name);
    this.version(1).stores({
      clients: 'id, name, status, createdAt',
      measurements: 'id, clientId, date, [clientId+date]',
      scheduleEntries: 'id, date, status, ownerType',
      workoutLogs: 'id, scheduleEntryId, clientId, ownerType, date, [clientId+date]',
      workoutDrafts: 'id, clientId, status, isTemplate, updatedAt',
      dayCompletions: 'date',
      settings: 'id',
    });
    this.version(2).stores({
      clients: 'id, name, status, createdAt',
      measurements: 'id, clientId, date, [clientId+date]',
      scheduleEntries: 'id, date, status, ownerType',
      workoutLogs: 'id, scheduleEntryId, clientId, ownerType, date, [clientId+date]',
      workoutDrafts: 'id, clientId, status, isTemplate, updatedAt',
      dayCompletions: 'date',
      settings: 'id',
      exerciseCatalog: 'id, name, createdAt',
    });
  }
}

export const db = new TrainerMeowDB();

export async function ensureSettings(database: TrainerMeowDB = db): Promise<AppSettings> {
  const existing = await database.settings.get('default');
  if (existing) {
    let changed = false;
    const next: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...existing,
      sessionPrices: {
        ...DEFAULT_SESSION_PRICES,
        ...(existing.sessionPrices ?? {}),
      },
    };
    if (existing.workEnd > '19:00') {
      next.workEnd = '19:00';
      changed = true;
    }
    if (!existing.sessionPrices) {
      changed = true;
    }
    if (changed) {
      await database.settings.put(next);
    }
    return next;
  }
  await database.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
