import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarPlus,
  ChevronRight,
  Dumbbell,
  Edit3,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { db, newId } from '../../db/database';
import {
  computeMeasurementDeltas,
  countWorkoutsInMonth,
  MEASUREMENT_FIELDS,
} from '../../domain/calculations';
import {
  addMinutesToTime,
  formatNumericDate,
  timeToMinutes,
  toDateKey,
} from '../../domain/dates';
import type { BodyMeasurement, ScheduleEntry } from '../../types';
import { EmptyState, LineSparkline, Modal } from '../../components/ui';
import { MeasurementFormModal } from '../clients/MeasurementFormModal';

export const SELF_MEASUREMENT_CLIENT_ID = '__self__';

interface MyWorkoutsViewProps {
  onOpenWorkoutLog: (workoutLogId: string) => void;
  onOpenSessionWorkout: (entry: ScheduleEntry) => void;
}

export function MyWorkoutsView({
  onOpenWorkoutLog,
  onOpenSessionWorkout,
}: MyWorkoutsViewProps) {
  const [subTab, setSubTab] = useState<'logs' | 'measurements' | 'planned'>('logs');
  const [planOpen, setPlanOpen] = useState(false);
  const [measureOpen, setMeasureOpen] = useState(false);
  const [editingMeasurement, setEditingMeasurement] = useState<BodyMeasurement | null>(null);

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

  const selfMeasurements = useLiveQuery(
    () =>
      db.measurements
        .where('clientId')
        .equals(SELF_MEASUREMENT_CLIENT_ID)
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

  const deltas = useMemo(
    () => computeMeasurementDeltas(selfMeasurements),
    [selfMeasurements]
  );

  const weightChartPoints = useMemo(() => {
    return [...selfMeasurements]
      .reverse()
      .filter((m) => typeof m.weight === 'number')
      .map((m) => ({
        label: formatNumericDate(m.date),
        value: m.weight as number,
      }));
  }, [selfMeasurements]);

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
          <h1 className="text-2xl font-medium leading-tight">Мої тренування</h1>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Особистий щоденник · не враховується у фінансах
          </p>
        </div>
        <button type="button" onClick={handleStartNow} className="btn-primary shrink-0 px-3.5 text-sm">
          <Play className="h-4 w-4" strokeWidth={1.5} />
          Почати
        </button>
      </div>

      {/* Personal Stats Summary */}
      <div className="card grid grid-cols-2 gap-3 p-4">
        <div className="card-subtle p-3">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Цього місяця
          </p>
          <p className="num mt-1 text-2xl font-medium">{thisMonthCount}</p>
        </div>
        <div className="card-subtle p-3">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Усього тренувань
          </p>
          <p className="num mt-1 text-2xl font-medium">{selfLogs.length}</p>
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
        <CalendarPlus className="h-4 w-4" strokeWidth={1.5} />
        Запланувати особисте тренування
      </button>

      {/* Sub-tabs: Щоденник · Заміри · Заплановані */}
      <div className="segmented grid grid-cols-3 gap-1">
        {(
          [
            ['logs', 'Щоденник'],
            ['measurements', 'Заміри'],
            ['planned', 'Заплановані'],
          ] as const
        ).map(([id, label]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className="segmented-item px-2 text-xs sm:text-sm"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              {label}
              {id === 'planned' && upcomingSelfSlots.length > 0 && (
                <span className="num ml-1 opacity-75">{upcomingSelfSlots.length}</span>
              )}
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
              description="Записуй власні робочі ваги й самопочуття — ці дані повністю ізольовані від клієнтів і фінансів"
              action={
                <button type="button" onClick={handleStartNow} className="btn-primary">
                  <Plus className="h-4 w-4" strokeWidth={1.5} /> Почати тренування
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
                  <div className="pill-self flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]">
                    <Dumbbell className="h-[18px] w-[18px]" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      <span className="num">{formatNumericDate(log.date)}</span>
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
                <ChevronRight
                  className="h-4 w-4 shrink-0"
                  strokeWidth={1.5}
                  style={{ color: 'var(--text-muted)' }}
                />
              </button>
            ))
          )}
        </div>
      )}

      {/* Tab: Personal Measurements */}
      {subTab === 'measurements' && (
        <div className="space-y-3">
          {weightChartPoints.length >= 2 && (
            <div className="card p-4">
              <p className="mb-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Динаміка ваги
              </p>
              <LineSparkline points={weightChartPoints} unit="кг" />
            </div>
          )}

          {selfMeasurements.length === 0 ? (
            <EmptyState
              title="Ще немає моїх замірів"
              description="Запиши свою вагу або обхвати — наступного разу тут буде видно різницю та графік"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingMeasurement(null);
                    setMeasureOpen(true);
                  }}
                  className="btn-primary"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.5} /> Додати заміри
                </button>
              }
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingMeasurement(null);
                  setMeasureOpen(true);
                }}
                className="btn-primary w-full"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} /> Додати заміри
              </button>

              {selfMeasurements.map((m) => {
                const d = deltas[m.id];
                return (
                  <div key={m.id} className="card space-y-2.5 p-4">
                    <div className="flex items-center justify-between">
                      <span className="num text-sm font-medium">{formatNumericDate(m.date)}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMeasurement(m);
                            setMeasureOpen(true);
                          }}
                          aria-label="Редагувати замір"
                          className="flex h-9 w-9 items-center justify-center rounded-lg"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Edit3 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => db.measurements.delete(m.id)}
                          aria-label="Видалити замір"
                          className="flex h-9 w-9 items-center justify-center rounded-lg"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {MEASUREMENT_FIELDS.map(({ key, label, unit }) => {
                        const val = m[key];
                        if (typeof val !== 'number') return null;
                        const diff = d?.vsPrev[key];
                        return (
                          <div key={key} className="card-subtle px-3 py-2">
                            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {label}
                            </p>
                            <p className="num mt-0.5 text-sm font-medium">
                              {val} {unit}
                            </p>
                            {typeof diff === 'number' && diff !== 0 && (
                              <p
                                className="num text-[11px]"
                                style={{ color: 'var(--accent-strong)' }}
                              >
                                {diff > 0 ? `+${diff}` : diff} {unit}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {m.notes && (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {m.notes}
                      </p>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Tab: Planned Self Sessions */}
      {subTab === 'planned' && (
        <div className="space-y-2.5">
          {upcomingSelfSlots.length === 0 ? (
            <EmptyState
              title="Немає запланованих тренувань"
              description="Заплануй власний час у календарі — він відобразиться нейтральним кольором і закриє слот від клієнтів"
            />
          ) : (
            upcomingSelfSlots.map((slot) => (
              <div
                key={slot.id}
                className="card flex items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {slot.title || 'Особисте тренування'}
                  </p>
                  <p className="num text-xs" style={{ color: 'var(--text-muted)' }}>
                    {formatNumericDate(slot.date)} · {slot.startTime}–{slot.endTime}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSessionWorkout(slot)}
                  className="btn-primary shrink-0 px-3 text-xs"
                >
                  <Play className="h-4 w-4" strokeWidth={1.5} />
                  Відкрити
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Personal Measurements Modal */}
      <MeasurementFormModal
        open={measureOpen}
        onClose={() => {
          setMeasureOpen(false);
          setEditingMeasurement(null);
        }}
        clientId={SELF_MEASUREMENT_CLIENT_ID}
        editingMeasurement={editingMeasurement}
      />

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
            <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
