import { db, type TrainerMeowDB } from '../db/database';
import { exportBackupPayload, importBackupPayload } from '../domain/backup';
import type { BackupPayload } from '../types';
import { supabase } from './supabaseClient';

export type SyncAction = 'push' | 'pull' | 'conflict' | 'noop';

export type CloudSyncState =
  | 'local'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'conflict'
  | 'error';

export interface SyncMeta {
  lastSyncedAt: string | null;
  localDirtyAt: string | null;
}

export interface RemoteSnapshot {
  payload: BackupPayload;
  updatedAt: string;
}

export interface CloudStorageAdapter {
  fetchSnapshot(userId: string): Promise<RemoteSnapshot | null>;
  upsertSnapshot(userId: string, payload: BackupPayload): Promise<string>;
}

const SYNC_META_KEY = 'trainer_meow_sync_meta';

export function readSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return { lastSyncedAt: null, localDirtyAt: null };
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return {
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      localDirtyAt: typeof parsed.localDirtyAt === 'string' ? parsed.localDirtyAt : null,
    };
  } catch {
    return { lastSyncedAt: null, localDirtyAt: null };
  }
}

export function writeSyncMeta(meta: SyncMeta): void {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage write errors in restricted browsing modes
  }
}

export function markLocalDirty(nowIso: string = new Date().toISOString()): SyncMeta {
  const current = readSyncMeta();
  const next: SyncMeta = { ...current, localDirtyAt: nowIso };
  writeSyncMeta(next);
  return next;
}

export function clearSyncMeta(): void {
  try {
    localStorage.removeItem(SYNC_META_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Pure deterministic sync planner.
 * Protects against silent overwrite when both local device and cloud changed independently.
 */
export function decideSyncAction(
  remoteUpdatedAt: string | null,
  lastSyncedAt: string | null,
  localDirtyAt: string | null,
  localHasData: boolean
): SyncAction {
  const isDirty = Boolean(localDirtyAt);

  // Cloud has no snapshot yet
  if (!remoteUpdatedAt) {
    return localHasData || isDirty ? 'push' : 'noop';
  }

  // First sign-in on this device (never synced yet)
  if (!lastSyncedAt) {
    if (!localHasData) return 'pull';
    // Device already has local records AND cloud already has data -> ask user
    return 'conflict';
  }

  const remoteTs = Date.parse(remoteUpdatedAt);
  const lastSyncTs = Date.parse(lastSyncedAt);
  const remoteChanged =
    Number.isFinite(remoteTs) && Number.isFinite(lastSyncTs)
      ? remoteTs > lastSyncTs
      : remoteUpdatedAt !== lastSyncedAt;

  if (remoteChanged && isDirty) return 'conflict';
  if (remoteChanged && !isDirty) return 'pull';
  if (!remoteChanged && isDirty) return 'push';
  return 'noop';
}

export async function hasMeaningfulLocalData(database: TrainerMeowDB = db): Promise<boolean> {
  const [clients, entries, logs, drafts, measurements, catalog] = await Promise.all([
    database.clients.count(),
    database.scheduleEntries.count(),
    database.workoutLogs.count(),
    database.workoutDrafts.count(),
    database.measurements.count(),
    database.exerciseCatalog.count(),
  ]);
  return clients + entries + logs + drafts + measurements + catalog > 0;
}

let isApplyingRemotePull = false;

export function getIsApplyingRemotePull(): boolean {
  return isApplyingRemotePull;
}

export const supabaseSnapshotAdapter: CloudStorageAdapter = {
  async fetchSnapshot(userId: string): Promise<RemoteSnapshot | null> {
    if (!supabase) throw new Error('Supabase не налаштовано.');
    const { data, error } = await supabase
      .from('trainer_snapshots')
      .select('payload, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      payload: data.payload as BackupPayload,
      updatedAt: String(data.updated_at),
    };
  },

  async upsertSnapshot(userId: string, payload: BackupPayload): Promise<string> {
    if (!supabase) throw new Error('Supabase не налаштовано.');
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('trainer_snapshots')
      .upsert(
        {
          user_id: userId,
          payload,
          updated_at: now,
        },
        { onConflict: 'user_id' }
      )
      .select('updated_at')
      .single();

    if (error) throw new Error(error.message);
    return String(data?.updated_at ?? now);
  },
};

export interface SyncRunResult {
  action: SyncAction;
  updatedAt?: string;
  remoteSnapshot?: RemoteSnapshot | null;
}

export async function runCloudSync(
  userId: string,
  adapter: CloudStorageAdapter = supabaseSnapshotAdapter,
  database: TrainerMeowDB = db,
  forceDirection?: 'push' | 'pull'
): Promise<SyncRunResult> {
  const remote = await adapter.fetchSnapshot(userId);
  const meta = readSyncMeta();
  const localHasData = await hasMeaningfulLocalData(database);

  const action: SyncAction =
    forceDirection ??
    decideSyncAction(
      remote?.updatedAt ?? null,
      meta.lastSyncedAt,
      meta.localDirtyAt,
      localHasData
    );

  if (action === 'conflict') {
    return { action: 'conflict', remoteSnapshot: remote };
  }

  if (action === 'pull' && remote) {
    isApplyingRemotePull = true;
    try {
      await importBackupPayload(remote.payload, database);
      writeSyncMeta({ lastSyncedAt: remote.updatedAt, localDirtyAt: null });
      return { action: 'pull', updatedAt: remote.updatedAt };
    } finally {
      isApplyingRemotePull = false;
    }
  }

  if (action === 'push') {
    const payload = await exportBackupPayload(database);
    const updatedAt = await adapter.upsertSnapshot(userId, payload);
    writeSyncMeta({ lastSyncedAt: updatedAt, localDirtyAt: null });
    return { action: 'push', updatedAt };
  }

  return { action: 'noop', updatedAt: remote?.updatedAt ?? meta.lastSyncedAt ?? undefined };
}

let hooksAttached = false;
const mutationListeners = new Set<() => void>();

/**
 * Attaches Dexie mutation hooks once across all synced tables so any local write
 * marks localDirtyAt and notifies the cloud sync hook.
 */
export function subscribeLocalMutations(listener: () => void): () => void {
  if (!hooksAttached) {
    hooksAttached = true;
    const notify = () => {
      if (isApplyingRemotePull) return;
      markLocalDirty();
      mutationListeners.forEach((fn) => fn());
    };

    const tables = [
      db.clients,
      db.measurements,
      db.scheduleEntries,
      db.workoutLogs,
      db.workoutDrafts,
      db.dayCompletions,
      db.settings,
      db.exerciseCatalog,
    ];

    for (const table of tables) {
      table.hook('creating', () => {
        notify();
      });
      table.hook('updating', () => {
        notify();
      });
      table.hook('deleting', () => {
        notify();
      });
    }
  }

  mutationListeners.add(listener);
  return () => {
    mutationListeners.delete(listener);
  };
}
