import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { TrainerMeowDB } from '../src/db/database';
import {
  buildSessionsCsv,
  exportBackupPayload,
  hashPin,
  importBackupPayload,
  validateBackupPayload,
} from '../src/domain/backup';
import type { Client, ScheduleEntry } from '../src/types';

describe('Spec 05: JSON backup/restore, CSV export & PIN hashing', () => {
  it('roundtrips all tables including exerciseCatalog via JSON export and import', async () => {
    const srcDb = new TrainerMeowDB(`test_spec05_src_${Date.now()}`);
    await srcDb.clients.add({
      id: 'c1',
      name: 'Аліна',
      telegram: '@alina',
      rate: 600,
      status: 'active',
      createdAt: '2026-12-18T10:00:00Z',
    });
    await srcDb.exerciseCatalog.add({
      id: 'ex1',
      name: 'Присідання',
      muscleGroup: 'Ноги / Сідниці',
      info: 'Коліна по носках',
      createdAt: '2026-12-18T10:00:00Z',
    });
    await srcDb.measurements.add({
      id: 'm1',
      clientId: '__self__',
      date: '2026-12-18',
      weight: 56.5,
      createdAt: '2026-12-18T10:00:00Z',
    });

    const exported = await exportBackupPayload(srcDb);
    expect(exported.version).toBe(1);
    expect(exported.app).toBe('trainer.meow');
    expect(exported.data.clients).toHaveLength(1);
    expect(exported.data.exerciseCatalog).toHaveLength(1);

    const dstDb = new TrainerMeowDB(`test_spec05_dst_${Date.now()}`);
    await importBackupPayload(exported, dstDb);

    expect(await dstDb.clients.count()).toBe(1);
    expect((await dstDb.exerciseCatalog.get('ex1'))?.info).toBe('Коліна по носках');
    expect((await dstDb.measurements.get('m1'))?.clientId).toBe('__self__');

    await srcDb.delete();
    await dstDb.delete();
  });

  it('rejects invalid backup files without touching existing database rows', async () => {
    const testDb = new TrainerMeowDB(`test_spec05_invalid_${Date.now()}`);
    await testDb.clients.add({
      id: 'keep-me',
      name: 'Оксана',
      rate: 500,
      status: 'active',
      createdAt: '',
    });

    expect(() => validateBackupPayload(null)).toThrow();
    expect(() => validateBackupPayload({ version: 2, data: {} })).toThrow();
    await expect(
      importBackupPayload({ version: 1, data: { clients: [] } }, testDb)
    ).rejects.toThrow();

    // Existing row must remain intact
    expect(await testDb.clients.get('keep-me')).toBeDefined();
    await testDb.delete();
  });

  it('builds UTF-8 BOM CSV escaping commas/quotes and excluding self sessions', () => {
    const clientsById: Record<string, Client> = {
      c1: { id: 'c1', name: 'Оксана, "VIP"', rate: 700, status: 'active', createdAt: '' },
    };
    const entries: ScheduleEntry[] = [
      {
        id: 's1',
        ownerType: 'client',
        sessionType: 'personal',
        clientIds: ['c1'],
        date: '2026-12-18',
        startTime: '10:00',
        endTime: '11:00',
        status: 'completed',
        price: 700,
        isPaid: true,
        createdAt: '',
      },
      {
        id: 's2',
        ownerType: 'self',
        sessionType: 'self',
        clientIds: [],
        date: '2026-12-18',
        startTime: '18:00',
        endTime: '19:00',
        status: 'completed',
        price: 0,
        isPaid: false,
        title: 'Спина',
        createdAt: '',
      },
    ];

    const csv = buildSessionsCsv(entries, clientsById);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Оксана, ""VIP"""');
    expect(csv).not.toContain('Спина');
  });

  it('hashes 4-digit PINs deterministically as SHA-256 hex without storing plaintext', async () => {
    const h1 = await hashPin('1234');
    const h2 = await hashPin('1234');
    const h3 = await hashPin('4321');
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).not.toContain('1234');
  });
});
