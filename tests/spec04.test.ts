import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { TrainerMeowDB, DEFAULT_SETTINGS } from '../src/db/database';
import {
  computeClientRevenueBreakdown,
  computeCustomRangeRevenue,
  computeFinanceSummary,
  computePersonalRecords,
  computeSessionTypeStats,
  computeSixMonthRevenue,
  computeWeekDailyRevenue,
  countWorkoutsInMonth,
  getDefaultSessionPrice,
} from '../src/domain/calculations';
import { SELF_MEASUREMENT_CLIENT_ID } from '../src/features/my/MyWorkoutsView';
import type { Client, ScheduleEntry, WorkoutLog } from '../src/types';

describe('Spec 04: finances KPIs, revenue charts & isolated personal workouts', () => {
  const clientsById: Record<string, Client> = {
    c1: { id: 'c1', name: 'Аліна', rate: 500, status: 'active', createdAt: '' },
    c2: { id: 'c2', name: 'Анна', rate: 500, status: 'active', createdAt: '' },
  };

  const entries: ScheduleEntry[] = [
    {
      id: 'f1',
      ownerType: 'client',
      sessionType: 'personal',
      clientIds: ['c1'],
      date: '2026-12-18',
      startTime: '09:00',
      endTime: '10:00',
      status: 'completed',
      price: 500,
      isPaid: true,
      createdAt: '',
    },
    {
      id: 'f2',
      ownerType: 'client',
      sessionType: 'split',
      clientIds: ['c1', 'c2'],
      date: '2026-12-18',
      startTime: '10:00',
      endTime: '11:00',
      status: 'completed',
      price: 900,
      isPaid: true,
      createdAt: '',
    },
    {
      id: 'f3',
      ownerType: 'client',
      sessionType: 'personal',
      clientIds: ['c2'],
      date: '2026-12-18',
      startTime: '12:00',
      endTime: '13:00',
      status: 'completed',
      price: 600,
      isPaid: false,
      createdAt: '',
    },
    {
      id: 'f4',
      ownerType: 'client',
      sessionType: 'personal',
      clientIds: ['c1'],
      date: '2026-12-19',
      startTime: '10:00',
      endTime: '11:00',
      status: 'planned',
      price: 500,
      isPaid: false,
      createdAt: '',
    },
    {
      id: 'f5',
      ownerType: 'client',
      sessionType: 'personal',
      clientIds: ['c1'],
      date: '2026-12-18',
      startTime: '14:00',
      endTime: '15:00',
      status: 'cancelled',
      price: 500,
      isPaid: true,
      createdAt: '',
    },
    // Self workout must contribute 0 even if price were somehow non-zero
    {
      id: 'f-self',
      ownerType: 'self',
      sessionType: 'self',
      clientIds: [],
      date: '2026-12-18',
      startTime: '18:00',
      endTime: '19:00',
      status: 'completed',
      price: 9999,
      isPaid: true,
      createdAt: '',
    },
  ];

  it('computes actual, potential, debt, avg check, and ignores self/cancelled sessions', () => {
    const summary = computeFinanceSummary(entries);
    expect(summary.actualIncome).toBe(1400); // 500 + 900
    expect(summary.debtIncome).toBe(600); // f3
    expect(summary.potentialIncome).toBe(2500); // 500 + 900 + 600 + 500
    expect(summary.completedCount).toBe(3);
    expect(summary.plannedCount).toBe(1);
    expect(summary.averageCheck).toBe(700); // 1400 / 2 paid completed
    expect(summary.unpaidCompleted).toHaveLength(1);
    expect(summary.unpaidCompleted[0].id).toBe('f3');
  });

  it('computes 6-month and weekly daily revenue buckets & client breakdown without double counting', () => {
    const sixMonths = computeSixMonthRevenue(entries, 2026, 11); // Dec 2026
    expect(sixMonths).toHaveLength(6);
    expect(sixMonths[5].label).toBe('гру');
    expect(sixMonths[5].amount).toBe(1400);
    expect(sixMonths[4].amount).toBe(0);

    const daily = computeWeekDailyRevenue(entries, '2026-12-18'); // Friday = index 4
    expect(daily).toHaveLength(7);
    expect(daily[4].amount).toBe(1400);

    const customShort = computeCustomRangeRevenue(entries, '2026-12-16', '2026-12-19');
    expect(customShort).toHaveLength(4);
    expect(customShort[2].label).toBe('18');
    expect(customShort[2].amount).toBe(1400);

    const customMultiMonth = computeCustomRangeRevenue(entries, '2026-10-01', '2026-12-18');
    expect(customMultiMonth).toHaveLength(3);
    expect(customMultiMonth[2].label).toBe('гру');
    expect(customMultiMonth[2].amount).toBe(1400);

    const breakdown = computeClientRevenueBreakdown(entries, clientsById);
    expect(breakdown).toHaveLength(2);
    expect(breakdown[0].label).toBe('Аліна + Анна');
    expect(breakdown[0].amount).toBe(900);
    expect(breakdown[1].label).toBe('Аліна');
    expect(breakdown[1].amount).toBe(500);
    expect(breakdown.reduce((s, r) => s + r.amount, 0)).toBe(1400);
  });

  it('computes personal records and monthly frequency strictly from self workout logs', () => {
    const logs: WorkoutLog[] = [
      {
        id: 'self-1',
        clientId: null,
        ownerType: 'self',
        date: '2026-12-05',
        exercises: [
          {
            id: 'e1',
            name: 'Станова тяга',
            sets: [
              { id: 's1', weight: 160, reps: 5 },
              { id: 's2', weight: 180, reps: 3 },
            ],
          },
        ],
        updatedAt: '',
      },
      {
        id: 'self-2',
        clientId: null,
        ownerType: 'self',
        date: '2026-12-15',
        exercises: [
          {
            id: 'e2',
            name: 'Станова тяга',
            sets: [{ id: 's3', weight: 180, reps: 5 }],
          },
        ],
        updatedAt: '',
      },
      // Client log must be ignored by computePersonalRecords
      {
        id: 'client-1',
        clientId: 'c1',
        ownerType: 'client',
        date: '2026-12-16',
        exercises: [
          {
            id: 'e3',
            name: 'Станова тяга',
            sets: [{ id: 's4', weight: 250, reps: 1 }],
          },
        ],
        updatedAt: '',
      },
    ];

    const prs = computePersonalRecords(logs);
    expect(prs).toHaveLength(1);
    expect(prs[0].maxWeight).toBe(180);
    expect(prs[0].reps).toBe(5);
    expect(prs[0].date).toBe('2026-12-15');

    const selfOnly = logs.filter((l) => l.ownerType === 'self');
    expect(countWorkoutsInMonth(selfOnly, 2026, 11)).toBe(2);
  });

  it('stores personal trainer measurements isolated under __self__ without mixing with clients', async () => {
    const testDb = new TrainerMeowDB(`test_spec04_self_m_${Date.now()}`);
    await testDb.measurements.bulkPut([
      {
        id: 'sm1',
        clientId: SELF_MEASUREMENT_CLIENT_ID,
        date: '2026-12-18',
        weight: 56.4,
        waist: 63,
        createdAt: '',
      },
      {
        id: 'cm1',
        clientId: 'client-1',
        date: '2026-12-18',
        weight: 75.0,
        createdAt: '',
      },
    ]);

    const selfOnly = await testDb.measurements
      .where('clientId')
      .equals(SELF_MEASUREMENT_CLIENT_ID)
      .toArray();
    expect(selfOnly).toHaveLength(1);
    expect(selfOnly[0].weight).toBe(56.4);
    await testDb.delete();
  });

  it('counts completed/planned sessions and revenue by type (personal, split, trio, strength)', () => {
    const withStrength: ScheduleEntry[] = [
      ...entries,
      {
        id: 'f-trio',
        ownerType: 'client',
        sessionType: 'trio',
        clientIds: ['c1', 'c2', 'c3'],
        date: '2026-12-18',
        startTime: '15:00',
        endTime: '16:00',
        status: 'completed',
        price: 1200,
        isPaid: true,
        createdAt: '',
      },
      {
        id: 'f-strength',
        ownerType: 'client',
        sessionType: 'strength',
        clientIds: [],
        date: '2026-12-18',
        startTime: '17:00',
        endTime: '18:00',
        status: 'completed',
        price: 700,
        isPaid: true,
        title: 'Силове',
        createdAt: '',
      },
    ];

    const stats = computeSessionTypeStats(withStrength);
    const byType = Object.fromEntries(stats.map((s) => [s.type, s]));
    expect(byType.personal.completedCount).toBe(2);
    expect(byType.personal.plannedCount).toBe(1);
    expect(byType.personal.income).toBe(500);
    expect(byType.split.completedCount).toBe(1);
    expect(byType.split.income).toBe(900);
    expect(byType.trio.completedCount).toBe(1);
    expect(byType.trio.income).toBe(1200);
    expect(byType.strength.completedCount).toBe(1);
    expect(byType.strength.income).toBe(700);

    const breakdown = computeClientRevenueBreakdown(withStrength, clientsById);
    expect(breakdown.some((r) => r.key === '__strength__' && r.amount === 700)).toBe(true);

    const customSettings = {
      ...DEFAULT_SETTINGS,
      sessionPrices: { personal: 500, split: 800, trio: 1100, strength: 600 },
    };
    expect(getDefaultSessionPrice('strength', customSettings)).toBe(600);
    expect(getDefaultSessionPrice('trio', customSettings)).toBe(1100);
  });
});
