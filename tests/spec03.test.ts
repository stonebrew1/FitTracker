import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db, TrainerMeowDB } from '../src/db/database';
import {
  computeExerciseHistory,
  findPreviousExerciseHint,
} from '../src/domain/calculations';
import { addExerciseToCatalog } from '../src/features/exercises/ExerciseCatalogModal';
import type { WorkoutLog } from '../src/types';

describe('Spec 03: workout logger hints, isolation & exercise history', () => {
  const logs: WorkoutLog[] = [
    {
      id: 'log-c1-old',
      clientId: 'c1',
      ownerType: 'client',
      date: '2026-12-05',
      exercises: [
        {
          id: 'e1',
          name: 'Жим гантелей лежачи',
          sets: [
            { id: 's1', weight: 18, reps: 10 },
            { id: 's2', weight: 20, reps: 10 },
          ],
        },
      ],
      updatedAt: '2026-12-05T11:00:00Z',
    },
    {
      id: 'log-c1-prev',
      clientId: 'c1',
      ownerType: 'client',
      date: '2026-12-12',
      exercises: [
        {
          id: 'e2',
          name: '  жим   гантелей лежачи ',
          sets: [
            { id: 's3', weight: 22, reps: 10 },
            { id: 's4', weight: 22, reps: 9 },
          ],
        },
      ],
      updatedAt: '2026-12-12T11:00:00Z',
    },
    {
      id: 'log-c2',
      clientId: 'c2',
      ownerType: 'client',
      date: '2026-12-16',
      exercises: [
        {
          id: 'e3',
          name: 'Жим гантелей лежачи',
          sets: [{ id: 's5', weight: 40, reps: 8 }],
        },
      ],
      updatedAt: '2026-12-16T11:00:00Z',
    },
    {
      id: 'log-self',
      clientId: null,
      ownerType: 'self',
      date: '2026-12-17',
      exercises: [
        {
          id: 'e4',
          name: 'Жим гантелей лежачи',
          sets: [{ id: 's6', weight: 50, reps: 6 }],
        },
      ],
      updatedAt: '2026-12-17T11:00:00Z',
    },
  ];

  it('finds the latest previous working weight for the exact client without cross-client leakage', () => {
    const hintC1 = findPreviousExerciseHint(
      logs,
      'Жим гантелей лежачи',
      'client',
      'c1',
      'log-c1-today',
      '2026-12-18'
    );
    expect(hintC1).toEqual({
      date: '2026-12-12',
      weight: 22,
      reps: 10,
      setsCount: 2,
    });

    // Self workout lookup only matches self logs
    const hintSelf = findPreviousExerciseHint(
      logs,
      'Жим гантелей лежачи',
      'self',
      null,
      'log-self-today',
      '2026-12-18'
    );
    expect(hintSelf?.weight).toBe(50);

    // Excluding log-c1-prev falls back to log-c1-old
    const fallback = findPreviousExerciseHint(
      logs,
      'Жим гантелей лежачи',
      'client',
      'c1',
      'log-c1-prev',
      '2026-12-12'
    );
    expect(fallback?.weight).toBe(20);
  });

  it('builds chronological max-weight history for an exercise', () => {
    const c1Logs = logs.filter((l) => l.clientId === 'c1');
    const history = computeExerciseHistory(c1Logs, 'жим гантелей лежачи');
    expect(history).toHaveLength(2);
    expect(history[0].date).toBe('2026-12-05');
    expect(history[0].maxWeight).toBe(20);
    expect(history[1].date).toBe('2026-12-12');
    expect(history[1].maxWeight).toBe(22);
  });

  it('stores completely independent logs per participant under one Split/Trio scheduleEntryId', async () => {
    const testDb = new TrainerMeowDB(`test_spec03_split_${Date.now()}`);
    await testDb.workoutLogs.bulkPut([
      {
        id: 'w-a',
        scheduleEntryId: 'split-1',
        clientId: 'c1',
        ownerType: 'client',
        date: '2026-12-18',
        exercises: [{ id: 'ea', name: 'Присід', sets: [{ id: 'sa', weight: 40, reps: 10 }] }],
        updatedAt: '2026-12-18T10:15:00Z',
      },
      {
        id: 'w-b',
        scheduleEntryId: 'split-1',
        clientId: 'c2',
        ownerType: 'client',
        date: '2026-12-18',
        exercises: [{ id: 'eb', name: 'Присід', sets: [{ id: 'sb', weight: 65, reps: 8 }] }],
        updatedAt: '2026-12-18T10:16:00Z',
      },
    ]);

    const splitLogs = await testDb.workoutLogs
      .where('scheduleEntryId')
      .equals('split-1')
      .toArray();
    expect(splitLogs).toHaveLength(2);
    expect(splitLogs.find((l) => l.clientId === 'c1')?.exercises[0].sets[0].weight).toBe(40);
    expect(splitLogs.find((l) => l.clientId === 'c2')?.exercises[0].sets[0].weight).toBe(65);
    await testDb.delete();
  });

  it('adds exercises with technique info to catalog and rejects case-insensitive duplicates', async () => {
    await db.exerciseCatalog.clear();
    const first = await addExerciseToCatalog(
      'Присідання зі штангою',
      'Ноги / Сідниці',
      'Квадрицепси, сідниці. Нейтральна спина.'
    );
    expect(first.ok).toBe(true);

    const dup = await addExerciseToCatalog('  присідання  зі штангою ');
    expect(dup.ok).toBe(false);

    const all = await db.exerciseCatalog.toArray();
    expect(all).toHaveLength(1);
    expect(all[0].muscleGroup).toBe('Ноги / Сідниці');
    expect(all[0].info).toBe('Квадрицепси, сідниці. Нейтральна спина.');
    await db.exerciseCatalog.clear();
  });
});
