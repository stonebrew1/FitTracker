import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarPlus,
  ChevronRight,
  Dumbbell,
  Play,
  Plus,
} from 'lucide-react';
import { db, newId } from '../../db/database';
import { countWorkoutsInMonth } from '../../domain/calculations';
import {
  addMinutesToTime,
  formatNumericDate,
  timeToMinutes,
  toDateKey,
} from '../../domain/dates';
import type { ScheduleEntry } from '../../types';
import { EmptyState, Modal } from '../../components/ui';

interface MyWorkoutsViewProps {
  onOpenWorkoutLog: (workoutLogId: string) => void;
  onOpenSessionWorkout: (entry: ScheduleEntry) => void;
}

export function MyWorkoutsView({
  onOpenWorkoutLog,
  onOpenSessionWorkout,
}: MyWorkoutsViewProps) {
  const [subTab, setSubTab] = useState<'logs' | 'planned'>('logs');
  const [planOpen, setPlanOpen] = useState(false);

  const [planDate, setPlanDate] = useState(toDateKey());
  const [planStart, setPlanStart] = useState('18:00');
  const [planEnd, setPlanEnd] = useState('19:15');
  const [planTitle, setPlanTitle] = useState('');

  const selfLogs = useLiveQuery(
    () =>
      db.workoutLogs
        .where('ownerType')
        .equals('self')
        .reverse()
        .sortBy('date'),
    [],
    []
  );

  const selfScheduled = useLiveQuery(
    () =>
      db.scheduleEntries
        .where('ownerType')
        .equals('self')
        .toArray(),
    [],
    []
  );

  const today = toDateKey();
  const now = new Date();
  const thisMonthCount = useMemo(
    () => countWorkoutsInMonth(selfLogs, now.getFullYear(), now.getMonth()),
    [selfLogs, now]
  );

  const upcomingSelfSlots = useMemo(
    () =>
      selfScheduled
        .filter((s) => s.status !== 'cancelled' && s.date >= today)
        .sort((a, b) =>
          a.date !== b.date
            ? a.date.localeCompare(b.date)
            : a.startTime.localeCompare(b.startTime)
        ),
    [selfScheduled, today]
  );

  const handleStartNow = async () => {
    const id = newId();
    await db.workoutLogs.add({
      id,
      clientId: null,
      ownerType: 'self',
      date: toDateKey(),
      startTime: new Date().toTimeString().slice(0, 5),
      title: 'Особисте тренування',
      exercises: [],
      updatedAt: new Date().toISOString(),
    });
    onOpenWorkoutLog(id);
  };

  const handlePlanSelfSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (timeToMinutes(planEnd) <= timeToMinutes(planStart)) return;
    await db.scheduleEntries.add({
      id: newId(),
      ownerType: 'self',
      sessionType: 'self',
      clientIds: [],
      date: planDate,
      startTime: planStart,
      endTime: planEnd,
      status: 'planned',
      price: 0,
      isPaid: false,
      title: planTitle.trim() || 'Особисте тренування',
      createdAt: new Date().toISOString(),
    });
    setPlanTitle('');
    setPlanOpen(false);
    setSubTab('planned');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight">
            Мої тренування
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Особистий щоденник · не враховується у фінансах
          </p>
        </div>
        <button type="button" onClick={handleStartNow} className="btn-primary shrink-0 px-3.5 text-sm">
          <Play className="h-4 w-4" />
          Почати
        </button>
      </div>

      {/* Personal Stats Summary */}
      <div className="card grid grid-cols-2 gap-2.5 p-3.5">
        <div className="card-subtle p-3 text-center">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Цього місяця
          </p>
          <p className="mt-0.5 text-2xl font-extrabold">{thisMonthCount}</p>
        </div>
        <div className="card-subtle p-3 text-center">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Усього тренувань
          </p>
          <p className="mt-0.5 text-2xl font-extrabold">{selfLogs.length}</p>
        </div>
      </div>

      {/* Quick plan button */}
      <button
        type="button"
        onClick={() => {
          setPlanDate(toDateKey());
          setPlanOpen(true);
        }}
        className="btn-secondary w-full text-sm"
      >
        <CalendarPlus className="h-4 w-4" />
        Запланувати особисте тренування
      </button>

      {/* Sub-tabs: Щоденник · Заплановані тренування */}
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl border p-1"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {(
          [
            ['logs', 'Щоденник'],
            ['planned', `Заплановані тренування (${upcomingSelfSlots.length})`],
          ] as const
        ).map(([id, label]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className="min-h-10 rounded-xl px-2 text-xs font-semibold sm:text-sm"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Tab: Personal Logs */}
      {subTab === 'logs' && (
        <div className="space-y-2.5">
          {selfLogs.length === 0 ? (
            <EmptyState
              title="Особистий щоденник порожній"
              description="Записуй власні робочі ваги й самопочуття — ці дані повністю ізольовані від клієнтів і фінансів."
              action={
                <button type="button" onClick={handleStartNow} className="btn-primary">
                  <Plus className="h-4 w-4" /> Почати тренування
                </button>
              }
            />
          ) : (
            selfLogs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => onOpenWorkoutLog(log.id)}
                className="card flex w-full items-center justify-between gap-3 p-4 text-left"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="pill-self flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                    <Dumbbell className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {formatNumericDate(log.date)}
                      {log.title ? ` · ${log.title}` : ''}
                    </p>
                    <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                      {log.exercises.length > 0
                        ? log.exercises
                            .slice(0, 3)
                            .map((ex) => `${ex.name} (${ex.sets.length})`)
                            .join(' · ')
                        : 'Без вправ'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              </button>
            ))
          )}
        </div>
      )}

      {/* Tab: Planned Self Sessions */}
      {subTab === 'planned' && (
        <div className="space-y-2.5">
          {upcomingSelfSlots.length === 0 ? (
            <EmptyState
              title="Немає запланованих тренувань"
              description="Заплануй власний час у календарі — він відобразиться нейтральним кольором і закриє слот від клієнтів."
            />
          ) : (
            upcomingSelfSlots.map((slot) => (
              <div
                key={slot.id}
                className="card flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {slot.title || 'Особисте тренування'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {formatNumericDate(slot.date)} · {slot.startTime}–{slot.endTime}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSessionWorkout(slot)}
                  className="btn-primary shrink-0 px-3 text-xs"
                >
                  <Play className="h-4 w-4" />
                  Відкрити
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Plan Personal Slot Modal */}
      <Modal
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        title="Запланувати особисте тренування"
        footer={
          <button type="submit" form="plan-self-form" className="btn-primary w-full">
            Додати в розклад
          </button>
        }
      >
        <form id="plan-self-form" onSubmit={handlePlanSelfSlot} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Фокус / група м'язів
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="Наприклад, Спина + плечі"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Дата
              </label>
              <input
                type="date"
                className="input-field"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Початок
              </label>
              <input
                type="time"
                className="input-field"
                value={planStart}
                onChange={(e) => {
                  const next = e.target.value;
                  setPlanStart(next);
                  setPlanEnd(addMinutesToTime(next, 75));
                }}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Кінець
              </label>
              <input
                type="time"
                className="input-field"
                value={planEnd}
                onChange={(e) => setPlanEnd(e.target.value)}
                required
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
