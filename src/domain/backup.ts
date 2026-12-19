import { db, DEFAULT_SETTINGS, type TrainerMeowDB } from '../db/database';
import {
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  type BackupPayload,
  type Client,
  type ScheduleEntry,
} from '../types';

export async function exportBackupPayload(
  database: TrainerMeowDB = db
): Promise<BackupPayload> {
  const [
    clients,
    measurements,
    scheduleEntries,
    workoutLogs,
    workoutDrafts,
    dayCompletions,
    settings,
    exerciseCatalog,
  ] = await Promise.all([
    database.clients.toArray(),
    database.measurements.toArray(),
    database.scheduleEntries.toArray(),
    database.workoutLogs.toArray(),
    database.workoutDrafts.toArray(),
    database.dayCompletions.toArray(),
    database.settings.toArray(),
    database.exerciseCatalog.toArray(),
  ]);

  return {
    version: 1,
    app: 'trainer.meow',
    exportedAt: new Date().toISOString(),
    data: {
      clients,
      measurements,
      scheduleEntries,
      workoutLogs,
      workoutDrafts,
      dayCompletions,
      settings: settings.length > 0 ? settings : [DEFAULT_SETTINGS],
      exerciseCatalog,
    },
  };
}

export function validateBackupPayload(input: unknown): BackupPayload {
  if (!input || typeof input !== 'object') {
    throw new Error('Некоректний файл: очікується JSON-об’єкт.');
  }
  const obj = input as Record<string, unknown>;
  if (obj.version !== 1 || !obj.data || typeof obj.data !== 'object') {
    throw new Error('Непідтримуваний формат або версія резервної копії.');
  }

  const data = obj.data as Record<string, unknown>;
  const requiredArrays = [
    'clients',
    'measurements',
    'scheduleEntries',
    'workoutLogs',
    'workoutDrafts',
    'dayCompletions',
    'settings',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      throw new Error(`У файлі відсутній коректний розділ "${key}".`);
    }
  }

  return obj as unknown as BackupPayload;
}

export async function importBackupPayload(
  rawInput: unknown,
  database: TrainerMeowDB = db
): Promise<void> {
  const payload = validateBackupPayload(rawInput);

  await database.transaction(
    'rw',
    [
      database.clients,
      database.measurements,
      database.scheduleEntries,
      database.workoutLogs,
      database.workoutDrafts,
      database.dayCompletions,
      database.settings,
      database.exerciseCatalog,
    ],
    async () => {
      await Promise.all([
        database.clients.clear(),
        database.measurements.clear(),
        database.scheduleEntries.clear(),
        database.workoutLogs.clear(),
        database.workoutDrafts.clear(),
        database.dayCompletions.clear(),
        database.settings.clear(),
        database.exerciseCatalog.clear(),
      ]);

      await Promise.all([
        database.clients.bulkPut(payload.data.clients),
        database.measurements.bulkPut(payload.data.measurements),
        database.scheduleEntries.bulkPut(payload.data.scheduleEntries),
        database.workoutLogs.bulkPut(payload.data.workoutLogs),
        database.workoutDrafts.bulkPut(payload.data.workoutDrafts),
        database.dayCompletions.bulkPut(payload.data.dayCompletions),
        database.settings.bulkPut(
          payload.data.settings.length > 0 ? payload.data.settings : [DEFAULT_SETTINGS]
        ),
        database.exerciseCatalog.bulkPut(payload.data.exerciseCatalog ?? []),
      ]);
    }
  );
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSessionsCsv(
  entries: ScheduleEntry[],
  clientsById: Record<string, Client>
): string {
  const header = ['Дата', 'Початок', 'Кінець', 'Тип', 'Клієнти', 'Статус', 'Ціна', 'Оплачено'];
  const rows = [...entries]
    .filter((e) => e.ownerType === 'client')
    .sort((a, b) =>
      a.date !== b.date ? b.date.localeCompare(a.date) : a.startTime.localeCompare(b.startTime)
    )
    .map((e) => {
      const clientNames =
        e.sessionType === 'strength' && e.clientIds.length === 0
          ? e.title?.trim() || 'Силове тренування'
          : e.clientIds
              .map((id) => clientsById[id]?.name ?? 'Видалений клієнт')
              .join(' + ');
      return [
        e.date,
        e.startTime,
        e.endTime,
        SESSION_TYPE_LABELS[e.sessionType],
        clientNames,
        SESSION_STATUS_LABELS[e.status],
        e.price,
        e.isPaid ? 'Так' : 'Ні',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

  // UTF-8 BOM so Excel opens Ukrainian text cleanly
  return `\uFEFF${[header.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`trainer.meow::pin::${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
