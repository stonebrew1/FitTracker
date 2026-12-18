import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { TrainerMeowDB } from '../src/db/database';
import {
  clearSyncMeta,
  decideSyncAction,
  runCloudSync,
  writeSyncMeta,
  type CloudStorageAdapter,
  type RemoteSnapshot,
} from '../src/sync/cloudSync';
import type { BackupPayload } from '../src/types';

// Simple in-memory localStorage mock for Node vitest environment
const memoryStorage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => memoryStorage.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memoryStorage.set(k, v);
    },
    removeItem: (k: string) => {
      memoryStorage.delete(k);
    },
  },
  configurable: true,
});

describe('Spec 06: offline-first Supabase cloud sync planner & roundtrip', () => {
  beforeEach(() => {
    memoryStorage.clear();
    clearSyncMeta();
  });

  it('decides sync action accurately across all offline/online branches', () => {
    // 1. Empty cloud + local data -> push
    expect(decideSyncAction(null, null, null, true)).toBe('push');
    // 2. Empty cloud + empty local -> noop
    expect(decideSyncAction(null, null, null, false)).toBe('noop');
    // 3. New device (no local data, no lastSyncedAt) + existing cloud -> pull
    expect(decideSyncAction('2026-12-18T12:00:00Z', null, null, false)).toBe('pull');
    // 4. First sign-in on device with local data + existing cloud -> conflict (never silent overwrite)
    expect(decideSyncAction('2026-12-18T12:00:00Z', null, null, true)).toBe('conflict');
    // 5. Remote newer + local clean -> pull
    expect(
      decideSyncAction('2026-12-18T14:00:00Z', '2026-12-18T12:00:00Z', null, true)
    ).toBe('pull');
    // 6. Local dirty + remote unchanged -> push
    expect(
      decideSyncAction('2026-12-18T12:00:00Z', '2026-12-18T12:00:00Z', '2026-12-18T13:00:00Z', true)
    ).toBe('push');
    // 7. Both remote newer AND local dirty -> conflict
    expect(
      decideSyncAction('2026-12-18T14:00:00Z', '2026-12-18T12:00:00Z', '2026-12-18T13:00:00Z', true)
    ).toBe('conflict');
    // 8. Equal timestamps + clean -> noop
    expect(
      decideSyncAction('2026-12-18T12:00:00Z', '2026-12-18T12:00:00Z', null, true)
    ).toBe('noop');
  });

  it('pushes from Device A and pulls cleanly to Device B via CloudStorageAdapter', async () => {
    const store: { row: RemoteSnapshot | null } = { row: null };
    const mockAdapter: CloudStorageAdapter = {
      async fetchSnapshot() {
        return store.row;
      },
      async upsertSnapshot(_userId: string, payload: BackupPayload) {
        const updatedAt = '2026-12-18T18:00:00.000Z';
        store.row = { payload, updatedAt };
        return updatedAt;
      },
    };

    // Device A (PC) adds a client and syncs -> pushes to cloud
    const pcDb = new TrainerMeowDB(`test_spec06_pc_${Date.now()}`);
    await pcDb.clients.add({
      id: 'c-sync-1',
      name: 'Олена',
      rate: 650,
      status: 'active',
      createdAt: '2026-12-18T10:00:00Z',
    });

    const pushRes = await runCloudSync('user-1', mockAdapter, pcDb);
    expect(pushRes.action).toBe('push');
    expect(store.row?.payload.data.clients).toHaveLength(1);

    // Device B (fresh iPhone) signs in -> pulls snapshot automatically
    clearSyncMeta();
    const phoneDb = new TrainerMeowDB(`test_spec06_phone_${Date.now()}`);
    const pullRes = await runCloudSync('user-1', mockAdapter, phoneDb);
    expect(pullRes.action).toBe('pull');
    expect((await phoneDb.clients.get('c-sync-1'))?.name).toBe('Олена');

    // Simulate simultaneous offline edit -> returns conflict until user picks direction
    store.row = {
      payload: store.row!.payload,
      updatedAt: '2026-12-18T19:00:00.000Z',
    };
    writeSyncMeta({
      lastSyncedAt: '2026-12-18T18:00:00.000Z',
      localDirtyAt: '2026-12-18T18:30:00.000Z',
    });
    const conflictRes = await runCloudSync('user-1', mockAdapter, phoneDb);
    expect(conflictRes.action).toBe('conflict');

    // Force push resolves conflict cleanly
    const resolved = await runCloudSync('user-1', mockAdapter, phoneDb, 'push');
    expect(resolved.action).toBe('push');

    await pcDb.delete();
    await phoneDb.delete();
  });
});
