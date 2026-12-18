import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { TrainerMeowDB, ensureSettings } from '../src/db/database';
import {
  computeMeasurementDeltas,
  draftToLoggedExercises,
} from '../src/domain/calculations';
import { buildTimeSlots, formatNumericDate, getInitials, getWeekDates } from '../src/domain/dates';
import type { BodyMeasurement, WorkoutDraft } from '../src/types';

describe('Spec 00: database & date utilities', () => {
  it('initializes default settings in IndexedDB', async () => {
    const testDb = new TrainerMeowDB(`test_spec00_${Date.now()}`);
    const settings = await ensureSettings(testDb);
    expect(settings.currency).toBe('грн');
    expect(settings.workStart).toBe('07:00');
    expect(settings.workEnd).toBe('22:00');
    expect(settings.pinEnabled).toBe(false);
    await testDb.delete();
  });

  it('computes Monday..Sunday week dates accurately', () => {
    // 2026-12-18 is Friday
    const week = getWeekDates('2026-12-18');
    expect(week[0]).toBe('2026-12-14');
    expect(week[6]).toBe('2026-12-20');
    expect(week).toHaveLength(7);
  });

  it('builds time slots, numeric dates, and client initials', () => {
    const slots = buildTimeSlots('07:00', '10:00', 60);
    expect(slots).toEqual(['07:00', '08:00', '09:00', '10:00']);
    expect(formatNumericDate('2026-12-18')).toBe('18-12-2026');
    expect(getInitials('Оксана Гнатюк')).toBe('ОГ');
    expect(getInitials('Аліна')).toBe('А');
  });
});

describe('Spec 01: measurements delta & workout draft conversion', () => {
  it('calculates deltas vs previous and vs earliest measurement with optional gaps', () => {
    const list: BodyMeasurement[] = [
      {
        id: 'm3',
        clientId: 'c1',
        date: '2026-12-18',
        weight: 62.5,
        waist: 68,
        hips: 96,
        createdAt: '2026-12-18T10:00:00Z',
      },
      {
        id: 'm2',
        clientId: 'c1',
        date: '2026-12-10',
        weight: 64.0,
        belly: 76,
        createdAt: '2026-12-10T10:00:00Z',
      },
      {
        id: 'm1',
        clientId: 'c1',
        date: '2026-12-01',
        weight: 65.2,
        waist: 71.5,
        hips: 98,
        createdAt: '2026-12-01T10:00:00Z',
      },
    ];

    const deltas = computeMeasurementDeltas(list);
    expect(deltas.m3.vsPrev.weight).toBe(-1.5);
    expect(deltas.m3.vsFirst.weight).toBe(-2.7);
    // waist skips m2 (missing) and compares to m1
    expect(deltas.m3.vsPrev.waist).toBe(-3.5);
    expect(deltas.m3.vsFirst.hips).toBe(-2);
    expect(deltas.m1.vsPrev).toEqual({});
  });

  it('converts a workout draft into logged exercises preserving sets and instructions', () => {
    const draft: WorkoutDraft = {
      id: 'd1',
      clientId: 'c1',
      isTemplate: false,
      title: 'День ніг',
      status: 'ready',
      exercises: [
        {
          id: 'e1',
          name: 'Присідання',
          plannedSets: 3,
          targetReps: 10,
          targetWeight: 45,
          instructions: 'Пауза внизу 1с',
        },
      ],
      updatedAt: '2026-12-18T10:00:00Z',
    };

    const logged = draftToLoggedExercises(draft);
    expect(logged).toHaveLength(1);
    expect(logged[0].name).toBe('Присідання');
    expect(logged[0].sets).toHaveLength(3);
    expect(logged[0].sets[0].weight).toBe(45);
    expect(logged[0].sets[0].reps).toBe(10);
    expect(logged[0].sets[0].comment).toBe('Пауза внизу 1с');
    expect(logged[0].sets[1].comment).toBeUndefined();
  });

  it('persists client social handles and supports updating measurements', async () => {
    const testDb = new TrainerMeowDB(`test_spec01_edits_${Date.now()}`);
    await testDb.clients.add({
      id: 'c1',
      name: 'Аліна',
      telegram: '@alina_fit',
      instagram: '@alina.insta',
      rate: 500,
      status: 'active',
      createdAt: '2026-12-18T10:00:00Z',
    });
    const savedClient = await testDb.clients.get('c1');
    expect(savedClient?.telegram).toBe('@alina_fit');
    expect(savedClient?.instagram).toBe('@alina.insta');

    await testDb.measurements.add({
      id: 'm1',
      clientId: 'c1',
      date: '2026-12-18',
      weight: 60.5,
      createdAt: '2026-12-18T10:00:00Z',
    });
    await testDb.measurements.update('m1', { weight: 60.0, waist: 67.5 });
    const updated = await testDb.measurements.get('m1');
    expect(updated?.weight).toBe(60.0);
    expect(updated?.waist).toBe(67.5);
    await testDb.delete();
  });
});
