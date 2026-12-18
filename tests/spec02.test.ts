import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db/database';
import {
  findOverlappingSession,
  getAvailableBookingHours,
  getClientsDisplayName,
  getDayProgress,
  isWithinClientBookingHours,
} from '../src/domain/calculations';
import { closeDayWithResolution } from '../src/features/schedule/DayCloseModal';
import type { Client, ScheduleEntry } from '../src/types';

describe('Spec 02: schedule progress, split/trio display & day completion', () => {
  it('excludes self and cancelled sessions from client day progress & income', () => {
    const entries: ScheduleEntry[] = [
      {
        id: 's1',
        ownerType: 'client',
        sessionType: 'personal',
        clientIds: ['c1'],
        date: '2026-12-18',
        startTime: '09:00',
        endTime: '10:00',
        status: 'completed',
        price: 500,
        isPaid: true,
        createdAt: '2026-12-18T08:00:00Z',
      },
      {
        id: 's2',
        ownerType: 'client',
        sessionType: 'split',
        clientIds: ['c1', 'c2'],
        date: '2026-12-18',
        startTime: '10:00',
        endTime: '11:00',
        status: 'planned',
        price: 800,
        isPaid: false,
        createdAt: '2026-12-18T08:00:00Z',
      },
      {
        id: 's3',
        ownerType: 'client',
        sessionType: 'trio',
        clientIds: ['c1', 'c2', 'c3'],
        date: '2026-12-18',
        startTime: '11:00',
        endTime: '12:00',
        status: 'cancelled',
        price: 1200,
        isPaid: false,
        createdAt: '2026-12-18T08:00:00Z',
      },
      {
        id: 's4',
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
        createdAt: '2026-12-18T08:00:00Z',
      },
    ];

    const progress = getDayProgress(entries);
    expect(progress.completedCount).toBe(1);
    expect(progress.totalActiveCount).toBe(2);
    expect(progress.pendingPlanned).toHaveLength(1);
    expect(progress.pendingPlanned[0].id).toBe('s2');
    expect(progress.completedPaidIncome).toBe(500);
  });

  it('formats Split and Trio display names cleanly', () => {
    const clientsById: Record<string, Client> = {
      c1: { id: 'c1', name: 'Аліна', rate: 500, status: 'active', createdAt: '' },
      c2: { id: 'c2', name: 'Анна', rate: 500, status: 'active', createdAt: '' },
      c3: { id: 'c3', name: 'Олена', rate: 500, status: 'active', createdAt: '' },
    };
    expect(getClientsDisplayName(['c1', 'c2'], clientsById)).toBe('Аліна + Анна');
    expect(getClientsDisplayName(['c1', 'c2', 'c3'], clientsById)).toBe('Аліна + Анна + Олена');
  });

  it('closes a day by resolving pending planned sessions and saving DayCompletion', async () => {
    const date = '2026-12-19';
    await db.scheduleEntries.where('date').equals(date).delete();
    await db.dayCompletions.delete(date);

    const seed: ScheduleEntry[] = [
      {
        id: 'dc1',
        ownerType: 'client',
        sessionType: 'personal',
        clientIds: ['c1'],
        date,
        startTime: '08:00',
        endTime: '09:00',
        status: 'completed',
        price: 600,
        isPaid: true,
        createdAt: '2026-12-19T07:00:00Z',
      },
      {
        id: 'dc2',
        ownerType: 'client',
        sessionType: 'split',
        clientIds: ['c1', 'c2'],
        date,
        startTime: '10:00',
        endTime: '11:00',
        status: 'planned',
        price: 900,
        isPaid: true,
        createdAt: '2026-12-19T07:00:00Z',
      },
    ];
    await db.scheduleEntries.bulkPut(seed);

    const completion = await closeDayWithResolution(date, seed, 'completed');
    expect(completion.isCompleted).toBe(true);
    expect(completion.totalSessions).toBe(2);
    expect(completion.totalIncome).toBe(1500);

    const updatedPending = await db.scheduleEntries.get('dc2');
    expect(updatedPending?.status).toBe('completed');
    const storedCompletion = await db.dayCompletions.get(date);
    expect(storedCompletion?.isCompleted).toBe(true);

    // Cleanup
    await db.scheduleEntries.where('date').equals(date).delete();
    await db.dayCompletions.delete(date);
  });

  it('returns only unoccupied hourly slots between 07:00 and 19:00', () => {
    const entries: ScheduleEntry[] = [
      {
        id: 'b1',
        ownerType: 'client',
        sessionType: 'personal',
        clientIds: ['c1'],
        date: '2026-12-18',
        startTime: '09:00',
        endTime: '10:00',
        status: 'planned',
        price: 500,
        isPaid: false,
        createdAt: '',
      },
      {
        id: 'b2',
        ownerType: 'self',
        sessionType: 'self',
        clientIds: [],
        date: '2026-12-18',
        startTime: '11:00',
        endTime: '12:30',
        status: 'planned',
        price: 0,
        isPaid: false,
        createdAt: '',
      },
      {
        id: 'b3',
        ownerType: 'client',
        sessionType: 'personal',
        clientIds: ['c2'],
        date: '2026-12-18',
        startTime: '14:00',
        endTime: '15:00',
        status: 'cancelled',
        price: 500,
        isPaid: false,
        createdAt: '',
      },
    ];

    const free = getAvailableBookingHours(entries);
    expect(free[0]).toBe('07:00');
    expect(free[free.length - 1]).toBe('19:00');
    expect(free).not.toContain('09:00');
    // 11:00-12:30 blocks both 11:00 and 12:00
    expect(free).not.toContain('11:00');
    expect(free).not.toContain('12:00');
    // Cancelled 14:00 remains available
    expect(free).toContain('14:00');
    // Editing b1 keeps its own 09:00 slot selectable
    expect(getAvailableBookingHours(entries, 'b1')).toContain('09:00');

    // Arbitrary minute overlap checks (e.g. 08:30 overlaps 09:00-10:00, 08:00 does not)
    expect(findOverlappingSession(entries, '08:30', '09:30')?.id).toBe('b1');
    expect(findOverlappingSession(entries, '08:00', '09:00')).toBeNull();
    expect(findOverlappingSession(entries, '10:00', '11:00')).toBeNull();
    expect(findOverlappingSession(entries, '10:15', '11:15')?.id).toBe('b2');
    // Cancelled 14:00 does not overlap 14:15-15:15
    expect(findOverlappingSession(entries, '14:15', '15:15')).toBeNull();

    // Client booking window: 07:00..19:00 inclusive
    expect(isWithinClientBookingHours('07:00')).toBe(true);
    expect(isWithinClientBookingHours('08:15')).toBe(true);
    expect(isWithinClientBookingHours('19:00')).toBe(true);
    expect(isWithinClientBookingHours('06:59')).toBe(false);
    expect(isWithinClientBookingHours('19:01')).toBe(false);
  });
});
