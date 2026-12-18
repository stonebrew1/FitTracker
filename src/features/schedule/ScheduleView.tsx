import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Dumbbell,
  Lock,
  Plus,
  Unlock,
} from 'lucide-react';
import { db } from '../../db/database';
import { formatMoney, getAvailableBookingHours, getClientsDisplayName, getDayProgress } from '../../domain/calculations';
import {
  addDays,
  addMinutesToTime,
  buildTimeSlots,
  formatFullDateUk,
  getInitials,
  getShortWeekday,
  parseDateKey,
  timeToMinutes,
  toDateKey,
  getWeekDates,
} from '../../domain/dates';
import {
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  type AppSettings,
  type Client,
  type DayCompletion,
  type ScheduleEntry,
} from '../../types';
import { EmptyState } from '../../components/ui';
import { BookingModal } from './BookingModal';
import { SessionActionModal } from './SessionActionModal';
import { DayCloseModal } from './DayCloseModal';

interface ScheduleViewProps {
  settings: AppSettings;
  preselectedClient?: Client | null;
  onClearPreselectedClient: () => void;
  onOpenSessionWorkout: (entry: ScheduleEntry) => void;
}

function initialViewMode(): 'day' | 'week' {
  if (typeof window !== 'undefined' && window.innerWidth >= 1024) return 'week';
  return 'day';
}

export function ScheduleView({
  settings,
  preselectedClient,
  onClearPreselectedClient,
  onOpenSessionWorkout,
}: ScheduleViewProps) {
  const today = toDateKey();
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewMode, setViewMode] = useState<'day' | 'week'>(initialViewMode);

  const [bookingOpen, setBookingOpen] = useState(Boolean(preselectedClient));
  const [bookingDate, setBookingDate] = useState<string | undefined>(undefined);
  const [bookingTime, setBookingTime] = useState<string | undefined>(undefined);
  const [editingEntry, setEditingEntry] = useState<ScheduleEntry | null>(null);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);

  const [dayCloseOpen, setDayCloseOpen] = useState(false);
  const [dayCloseSummary, setDayCloseSummary] = useState<DayCompletion | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const clients = useLiveQuery(() => db.clients.toArray(), [], []);
  const clientsById = useMemo(
    () => Object.fromEntries(clients.map((c) => [c.id, c])),
    [clients]
  );

  const weekEntries = useLiveQuery(
    () =>
      db.scheduleEntries
        .where('date')
        .between(weekStart, weekEnd, true, true)
        .toArray(),
    [weekStart, weekEnd],
    []
  );

  const weekCompletions = useLiveQuery(
    () =>
      db.dayCompletions
        .where('date')
        .between(weekStart, weekEnd, true, true)
        .toArray(),
    [weekStart, weekEnd],
    []
  );

  const completionsByDate = useMemo(
    () => Object.fromEntries(weekCompletions.map((c) => [c.date, c])),
    [weekCompletions]
  );

  const entriesByDate = useMemo(() => {
    const map: Record<string, ScheduleEntry[]> = {};
    for (const d of weekDates) map[d] = [];
    for (const e of weekEntries) {
      if (!map[e.date]) map[e.date] = [];
      map[e.date].push(e);
    }
    for (const d of Object.keys(map)) {
      map[d].sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [weekDates, weekEntries]);

  const selectedDayEntries = entriesByDate[selectedDate] ?? [];
  const selectedDayCompletion = completionsByDate[selectedDate];
  const isSelectedDayLocked = Boolean(selectedDayCompletion?.isCompleted);
  const dayProgress = useMemo(() => getDayProgress(selectedDayEntries), [selectedDayEntries]);

  const activeEntry = useMemo(
    () => weekEntries.find((e) => e.id === activeEntryId) ?? null,
    [weekEntries, activeEntryId]
  );

  const timeSlots = useMemo(() => {
    const cappedEnd = settings.workEnd > '19:00' ? '19:00' : settings.workEnd;
    return buildTimeSlots(settings.workStart, cappedEnd, settings.slotStepMinutes);
  }, [settings.workStart, settings.workEnd, settings.slotStepMinutes]);

  const openNewBooking = (date = selectedDate, time = '10:00') => {
    setEditingEntry(null);
    setBookingDate(date);
    setBookingTime(time);
    setBookingOpen(true);
  };

  const closeBooking = () => {
    setBookingOpen(false);
    setEditingEntry(null);
    onClearPreselectedClient();
  };

  const toggleQuickCompleted = async (entry: ScheduleEntry) => {
    if (completionsByDate[entry.date]?.isCompleted) return;
    const nextStatus = entry.status === 'completed' ? 'planned' : 'completed';
    await db.scheduleEntries.update(entry.id, { status: nextStatus });
  };

  const handleUnlockDay = async () => {
    await db.dayCompletions.delete(selectedDate);
  };

  const handleDropOnSlot = async (targetDate: string, targetStartTime: string) => {
    if (!draggingId) return;
    const dragged = weekEntries.find((e) => e.id === draggingId);
    setDraggingId(null);
    if (!dragged) return;
    if (completionsByDate[dragged.date]?.isCompleted || completionsByDate[targetDate]?.isCompleted) {
      return;
    }
    const duration =
      dragged.ownerType === 'client'
        ? 60
        : Math.max(30, timeToMinutes(dragged.endTime) - timeToMinutes(dragged.startTime));
    if (dragged.ownerType === 'client') {
      const targetDayEntries = entriesByDate[targetDate] ?? [];
      const freeHours = getAvailableBookingHours(targetDayEntries, dragged.id);
      if (!freeHours.includes(targetStartTime)) return;
    }
    await db.scheduleEntries.update(dragged.id, {
      date: targetDate,
      startTime: targetStartTime,
      endTime: addMinutesToTime(targetStartTime, duration),
    });
  };

  const statusPillClass = (entry: ScheduleEntry): string => {
    if (entry.ownerType === 'self') return 'pill-self';
    if (entry.status === 'completed') return 'pill-completed';
    if (entry.status === 'cancelled') return 'pill-cancelled';
    return 'pill-planned';
  };

  const progressPct =
    dayProgress.totalActiveCount > 0
      ? Math.round((dayProgress.completedCount / dayProgress.totalActiveCount) * 100)
      : 0;

  return (
    <div
      className={
        viewMode === 'day' ? 'mx-auto max-w-2xl space-y-4' : 'space-y-2.5'
      }
    >
      {/* Top Header (Mobile-first, zero layout jump) */}
      <div className="space-y-3">
        {/* Row 1: Title + Date on left, fixed week arrows on right */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-medium leading-tight">
              {selectedDate === today ? 'Сьогодні' : 'Розклад'}
            </h1>
            <p className="truncate text-sm capitalize" style={{ color: 'var(--text-muted)' }}>
              {formatFullDateUk(selectedDate)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, -7))}
              aria-label="Попередній тиждень"
              className="btn-secondary h-11 w-11 px-0"
            >
              <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => addDays(d, 7))}
              aria-label="Наступний тиждень"
              className="btn-secondary h-11 w-11 px-0"
            >
              <ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Row 2: + Записати (+ Сьогодні next to it) on left, День/Тиждень toggle pinned right */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              disabled={isSelectedDayLocked}
              onClick={() => openNewBooking(selectedDate, '10:00')}
              className="btn-primary shrink-0 px-3.5 text-sm"
            >
              <Plus className="h-4 w-4" strokeWidth={1.5} />
              Записати
            </button>

            {selectedDate !== today && (
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className="btn-secondary shrink-0 px-3 text-xs"
              >
                Сьогодні
              </button>
            )}
          </div>

          <div className="segmented inline-flex shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className="segmented-item flex items-center gap-1.5 px-2.5 text-xs sm:px-3"
              style={{
                backgroundColor: viewMode === 'day' ? 'var(--accent)' : 'transparent',
                color: viewMode === 'day' ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              <CalendarDays className="hidden h-4 w-4 sm:block" strokeWidth={1.5} />
              День
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className="segmented-item flex items-center gap-1.5 px-2.5 text-xs sm:px-3"
              style={{
                backgroundColor: viewMode === 'week' ? 'var(--accent)' : 'transparent',
                color: viewMode === 'week' ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              <Columns3 className="hidden h-4 w-4 sm:block" strokeWidth={1.5} />
              Тиждень
            </button>
          </div>
        </div>
      </div>

      {/* Day Progress & Close Day Widget */}
      <div
        className={`card flex ${
          viewMode === 'week'
            ? 'flex-row items-center justify-between gap-3 px-3.5 py-2.5'
            : 'flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between'
        }`}
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2">
            {isSelectedDayLocked ? (
              <span className="badge pill-completed">
                <Lock className="h-3.5 w-3.5" strokeWidth={1.5} /> День закрито
              </span>
            ) : (
              <span className="truncate text-xs font-medium sm:text-sm">
                Виконано:{' '}
                <span className="num">
                  {dayProgress.completedCount}/{dayProgress.totalActiveCount}
                </span>
              </span>
            )}
            {dayProgress.completedPaidIncome > 0 && (
              <span className="num shrink-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                · {formatMoney(dayProgress.completedPaidIncome, settings.currency)}
              </span>
            )}
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded"
            style={{ backgroundColor: 'var(--surface-2)' }}
          >
            <div
              className="h-full rounded transition-[width] duration-200"
              style={{
                width: `${isSelectedDayLocked ? 100 : progressPct}%`,
                backgroundColor: 'var(--accent-strong)',
              }}
            />
          </div>
        </div>

        {isSelectedDayLocked ? (
          <button
            type="button"
            onClick={handleUnlockDay}
            className={`btn-secondary shrink-0 text-xs ${
              viewMode === 'week' ? 'min-h-9 px-2.5 py-1' : ''
            }`}
          >
            <Unlock className="h-4 w-4" strokeWidth={1.5} />
            <span>{viewMode === 'week' ? 'Розблокувати' : 'Розблокувати день'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDayCloseSummary(null);
              setDayCloseOpen(true);
            }}
            className={`btn-secondary shrink-0 text-xs ${
              viewMode === 'week' ? 'min-h-9 px-2.5 py-1' : ''
            }`}
          >
            <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
            <span>{viewMode === 'week' ? 'Завершити' : 'Завершити день'}</span>
          </button>
        )}
      </div>

      {/* DAY VIEW (Setform-inspired strip + vertical list) */}
      {viewMode === 'day' && (
        <div className="space-y-4">
          {/* 7-day strip */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekDates.map((dKey) => {
              const selected = dKey === selectedDate;
              const isToday = dKey === today;
              const dayItems = (entriesByDate[dKey] ?? []).filter((e) => e.status !== 'cancelled');
              const isClosed = Boolean(completionsByDate[dKey]?.isCompleted);
              const dayNum = parseDateKey(dKey).getDate();

              return (
                <button
                  key={dKey}
                  type="button"
                  onClick={() => setSelectedDate(dKey)}
                  className="flex h-16 flex-col items-center justify-center gap-1 rounded-[12px] border py-2 transition-[background-color,border-color,color] duration-150"
                  style={{
                    backgroundColor: selected ? 'var(--accent)' : 'var(--surface)',
                    color: selected ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: isToday && !selected ? 'var(--accent-strong)' : 'var(--border)',
                  }}
                >
                  <span className="text-[11px] opacity-75">
                    {getShortWeekday(dKey)}
                  </span>
                  <span className="num text-sm font-medium leading-none">{dayNum}</span>
                  <div className="flex h-2.5 items-center gap-0.5">
                    {isClosed ? (
                      <Check className="h-3 w-3" strokeWidth={1.8} />
                    ) : (
                      dayItems.slice(0, 4).map((it) => (
                        <span
                          key={it.id}
                          className="h-1 w-1 rounded-full"
                          style={{
                            backgroundColor: selected
                              ? 'var(--accent-text)'
                              : 'var(--accent-strong)',
                          }}
                        />
                      ))
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Vertical Day Sessions List */}
          {selectedDayEntries.length === 0 ? (
            <EmptyState
              title="На цей день записів немає"
              description="Додай персональне, спліт, тріо або власне тренування у розклад."
              action={
                !isSelectedDayLocked ? (
                  <button
                    type="button"
                    onClick={() => openNewBooking(selectedDate, '10:00')}
                    className="btn-primary"
                  >
                    <Plus className="h-4 w-4" /> Записати тренування
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-2.5">
              {selectedDayEntries.map((entry) => {
                const isClient = entry.ownerType === 'client';
                const label = isClient
                  ? getClientsDisplayName(entry.clientIds, clientsById)
                  : entry.title || 'Особисте тренування';
                const isDone = entry.status === 'completed';

                return (
                  <div key={entry.id} className="flex items-stretch gap-3">
                    <div className="num flex w-12 shrink-0 flex-col items-end justify-center text-right">
                      <span className="text-sm font-medium">{entry.startTime}</span>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {entry.endTime}
                      </span>
                    </div>

                    <div className="card flex min-w-0 flex-1 items-center gap-3 p-3.5">
                      <button
                        type="button"
                        onClick={() => setActiveEntryId(entry.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-xs font-medium ${statusPillClass(entry)}`}
                        >
                          {isClient ? (
                            getInitials(label)
                          ) : (
                            <Dumbbell className="h-4 w-4" strokeWidth={1.5} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`truncate text-sm font-medium ${
                                entry.status === 'cancelled' ? 'line-through opacity-60' : ''
                              }`}
                            >
                              {label}
                            </p>
                            {entry.sessionType !== 'personal' && (
                              <span className={`badge text-[11px] ${statusPillClass(entry)}`}>
                                {SESSION_TYPE_LABELS[entry.sessionType]}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                            {SESSION_STATUS_LABELS[entry.status]}
                            {isClient ? (
                              <>
                                {' · '}
                                <span className="num">{formatMoney(entry.price, settings.currency)}</span>
                                {` · ${entry.isPaid ? 'Оплачено' : 'Не оплачено'}`}
                              </>
                            ) : (
                              ' · Особистий час'
                            )}
                          </p>
                        </div>
                      </button>

                      {/* 1-tap Done checkmark */}
                      {entry.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={isSelectedDayLocked}
                          onClick={() => toggleQuickCompleted(entry)}
                          aria-label={isDone ? 'Зняти відмітку Виконано' : 'Позначити Виконано'}
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border transition-[background-color,border-color,color] duration-150 disabled:opacity-40"
                          style={{
                            backgroundColor: isDone ? 'var(--accent)' : 'var(--surface-2)',
                            color: isDone ? 'var(--accent-text)' : 'var(--text-muted)',
                            borderColor: isDone ? 'var(--accent-strong)' : 'var(--border)',
                          }}
                        >
                          <Check className="h-[18px] w-[18px]" strokeWidth={1.6} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* WEEKLY 7-COLUMN GRID VIEW (fits 100% width with zero horizontal scroll) */}
      {viewMode === 'week' && (
        <div className="card overflow-hidden">
          <div className="w-full">
            {/* Day Column Headers */}
            <div
              className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))] border-b sm:grid-cols-[54px_repeat(7,minmax(0,1fr))]"
              style={{ borderColor: 'var(--border)' }}
            >
              <div
                className="flex items-center justify-center p-1 text-[10px] font-semibold sm:p-2 sm:text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="sm:hidden">Год</span>
                <span className="hidden sm:inline">Час</span>
              </div>
              {weekDates.map((dKey) => {
                const isSelected = dKey === selectedDate;
                const isToday = dKey === today;
                const isClosed = Boolean(completionsByDate[dKey]?.isCompleted);
                return (
                  <button
                    key={dKey}
                    type="button"
                    onClick={() => {
                      setSelectedDate(dKey);
                    }}
                    className="flex flex-col items-center justify-center border-l py-1 text-center transition-colors sm:py-2"
                    style={{
                      borderColor: 'var(--border)',
                      backgroundColor: isSelected ? 'var(--surface-2)' : 'transparent',
                    }}
                  >
                    <span
                      className="text-[10px] leading-none sm:text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {getShortWeekday(dKey)}
                    </span>
                    <span
                      className="num mt-0.5 flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-medium sm:h-6 sm:w-6 sm:text-xs"
                      style={{
                        backgroundColor: isToday ? 'var(--accent)' : 'transparent',
                        color: isToday ? 'var(--accent-text)' : 'var(--text)',
                      }}
                    >
                      {parseDateKey(dKey).getDate()}
                    </span>
                    {isClosed && (
                      <Check
                        className="mt-0.5 h-2.5 w-2.5"
                        strokeWidth={2}
                        style={{ color: 'var(--accent-strong)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Hourly Rows */}
            {timeSlots.map((slot) => {
              const slotStartMin = timeToMinutes(slot);
              const slotEndMin = slotStartMin + settings.slotStepMinutes;

              return (
                <div
                  key={slot}
                  className="grid grid-cols-[36px_repeat(7,minmax(0,1fr))] border-b last:border-b-0 sm:grid-cols-[54px_repeat(7,minmax(0,1fr))]"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div
                    className="num flex items-center justify-center text-[10px] sm:text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {slot}
                  </div>
                  {weekDates.map((dKey) => {
                    const isClosed = Boolean(completionsByDate[dKey]?.isCompleted);
                    const slotEntries = (entriesByDate[dKey] ?? []).filter((e) => {
                      const m = timeToMinutes(e.startTime);
                      return m >= slotStartMin && m < slotEndMin;
                    });

                    return (
                      <div
                        key={dKey}
                        onDragOver={(ev) => {
                          if (!isClosed) ev.preventDefault();
                        }}
                        onDrop={() => handleDropOnSlot(dKey, slot)}
                        onClick={() => {
                          if (!isClosed && slotEntries.length === 0) {
                            setSelectedDate(dKey);
                            openNewBooking(dKey, slot);
                          }
                        }}
                        className="min-h-8 space-y-0.5 border-l p-0.5 transition-colors sm:min-h-11 sm:p-1"
                        style={{
                          borderColor: 'var(--border)',
                          cursor: !isClosed && slotEntries.length === 0 ? 'pointer' : 'default',
                        }}
                      >
                        {slotEntries.map((entry) => {
                          const label =
                            entry.ownerType === 'client'
                              ? getClientsDisplayName(entry.clientIds, clientsById)
                              : entry.title || 'Моє';
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              draggable={!isClosed}
                              onDragStart={() => setDraggingId(entry.id)}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                setSelectedDate(dKey);
                                setActiveEntryId(entry.id);
                              }}
                              title={`${entry.startTime} ${label}`}
                              className={`block w-full overflow-hidden rounded-[6px] px-1 py-0.5 text-left text-[10px] leading-tight font-medium sm:px-2 sm:py-1 sm:text-[11px] ${statusPillClass(entry)}`}
                            >
                              <div className="truncate">{label}</div>
                              <div className="num hidden items-center justify-between opacity-75 sm:flex">
                                <span>{entry.startTime}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modals */}
      <BookingModal
        open={bookingOpen || Boolean(preselectedClient)}
        onClose={closeBooking}
        currency={settings.currency}
        initialDate={bookingDate ?? selectedDate}
        initialStartTime={bookingTime ?? '10:00'}
        initialClient={preselectedClient}
        editingEntry={editingEntry}
      />

      <SessionActionModal
        entry={activeEntry}
        clientsById={clientsById}
        currency={settings.currency}
        isDayLocked={activeEntry ? Boolean(completionsByDate[activeEntry.date]?.isCompleted) : false}
        onClose={() => setActiveEntryId(null)}
        onEdit={(entry) => {
          setEditingEntry(entry);
          setBookingOpen(true);
        }}
        onOpenWorkout={onOpenSessionWorkout}
      />

      <DayCloseModal
        open={dayCloseOpen}
        date={selectedDate}
        entriesForDay={selectedDayEntries}
        clientsById={clientsById}
        currency={settings.currency}
        summaryResult={dayCloseSummary}
        onClosed={(res) => setDayCloseSummary(res)}
        onClose={() => {
          setDayCloseOpen(false);
          setDayCloseSummary(null);
        }}
      />
    </div>
  );
}
