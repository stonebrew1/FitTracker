import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Circle,
  Edit3,
  FileText,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { db, newId } from '../../db/database';
import {
  computeExerciseHistory,
  computeMeasurementDeltas,
  formatMoney,
  MEASUREMENT_FIELDS,
} from '../../domain/calculations';
import { formatNumericDate, formatShortDateUk, getInitials, toDateKey } from '../../domain/dates';
import {
  CLIENT_GOAL_LABELS,
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  type BodyMeasurement,
  type Client,
} from '../../types';
import { EmptyState, LineSparkline, Modal } from '../../components/ui';
import { ClientFormModal } from './ClientFormModal';
import { MeasurementFormModal } from './MeasurementFormModal';
import { DraftsModal } from './DraftsModal';

interface ClientDetailViewProps {
  clientId: string;
  currency: string;
  onBack: () => void;
  onOpenWorkoutLog: (workoutLogId: string) => void;
  onBookSessionForClient: (client: Client) => void;
}

export function ClientDetailView({
  clientId,
  currency,
  onBack,
  onOpenWorkoutLog,
  onBookSessionForClient,
}: ClientDetailViewProps) {
  const [subTab, setSubTab] = useState<'workouts' | 'progress' | 'payments'>('workouts');
  const [progressTab, setProgressTab] = useState<'measurements' | 'exercises'>('measurements');
  const [editOpen, setEditOpen] = useState(false);
  const [measureOpen, setMeasureOpen] = useState(false);
  const [editingMeasurement, setEditingMeasurement] = useState<BodyMeasurement | null>(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);

  const client = useLiveQuery(() => db.clients.get(clientId), [clientId]);

  const measurements = useLiveQuery(
    () =>
      db.measurements
        .where('clientId')
        .equals(clientId)
        .reverse()
        .sortBy('date'),
    [clientId],
    []
  );

  const workoutLogs = useLiveQuery(
    () =>
      db.workoutLogs
        .where('clientId')
        .equals(clientId)
        .reverse()
        .sortBy('date'),
    [clientId],
    []
  );

  const sessions = useLiveQuery(
    () =>
      db.scheduleEntries
        .filter((e) => e.ownerType === 'client' && e.clientIds.includes(clientId))
        .reverse()
        .sortBy('date'),
    [clientId],
    []
  );

  const deltas = useMemo(() => computeMeasurementDeltas(measurements), [measurements]);

  const weightChartPoints = useMemo(() => {
    return [...measurements]
      .reverse()
      .filter((m) => typeof m.weight === 'number')
      .map((m) => ({
        label: formatNumericDate(m.date),
        value: m.weight as number,
      }));
  }, [measurements]);

  const uniqueExercises = useMemo(() => {
    const map = new Map<string, { name: string; count: number; maxWeight: number }>();
    for (const log of workoutLogs) {
      for (const ex of log.exercises) {
        const key = ex.name.trim().toLowerCase();
        if (!key) continue;
        const maxW = ex.sets.reduce((m, s) => Math.max(m, s.weight), 0);
        const cur = map.get(key);
        if (cur) {
          cur.count += 1;
          cur.maxWeight = Math.max(cur.maxWeight, maxW);
        } else {
          map.set(key, { name: ex.name.trim(), count: 1, maxWeight: maxW });
        }
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [workoutLogs]);

  const exerciseHistory = useMemo(() => {
    if (!selectedExercise) return [];
    return computeExerciseHistory(workoutLogs, selectedExercise);
  }, [workoutLogs, selectedExercise]);

  if (!client) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="btn-secondary">
          <ArrowLeft className="h-4 w-4" /> Назад
        </button>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Клієнта не знайдено.
        </p>
      </div>
    );
  }

  const today = toDateKey();
  const nextSession = [...sessions]
    .filter((s) => s.status === 'planned' && s.date >= today)
    .sort((a, b) =>
      a.date !== b.date ? a.date.localeCompare(b.date) : a.startTime.localeCompare(b.startTime)
    )[0];

  const handleStartWorkoutNow = async () => {
    const logId = newId();
    await db.workoutLogs.add({
      id: logId,
      clientId: client.id,
      ownerType: 'client',
      date: toDateKey(),
      startTime: new Date().toTimeString().slice(0, 5),
      exercises: [],
      updatedAt: new Date().toISOString(),
    });
    onOpenWorkoutLog(logId);
  };

  const togglePaid = async (sessionId: string, current: boolean) => {
    await db.scheduleEntries.update(sessionId, { isPaid: !current });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="До списку клієнтів"
            className="flex h-11 w-11 items-center justify-center rounded-xl border"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div
            className="flex h-12 w-12 items-center justify-center rounded-full text-base font-bold"
            style={{ backgroundColor: 'var(--planned-bg)', color: 'var(--planned-text)' }}
          >
            {getInitials(client.name)}
          </div>
          <div>
            <h1 className="text-xl font-extrabold leading-tight">{client.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              {client.goal && <span>{CLIENT_GOAL_LABELS[client.goal]}</span>}
              {client.rate > 0 && <span>· {formatMoney(client.rate, currency)}</span>}
              {client.phone && <span>· {client.phone}</span>}
            </div>
            {(client.telegram || client.instagram) && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                {client.telegram && (
                  <a
                    href={`https://t.me/${client.telegram.replace(/^@/, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="pill-self rounded-full px-2.5 py-0.5 font-medium"
                  >
                    TG: {client.telegram}
                  </a>
                )}
                {client.instagram && (
                  <a
                    href={`https://instagram.com/${client.instagram.replace(/^@/, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="pill-self rounded-full px-2.5 py-0.5 font-medium"
                  >
                    IG: {client.instagram}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditOpen(true)}
          aria-label="Редагувати клієнта"
          className="flex h-11 w-11 items-center justify-center rounded-xl border"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <Edit3 className="h-4 w-4" />
        </button>
      </div>

      {/* Notes preview */}
      <button
        type="button"
        onClick={() => setEditOpen(true)}
        className="w-full text-left text-sm"
        style={{ color: client.notes ? 'var(--text)' : 'var(--text-muted)' }}
      >
        {client.notes ? `📝 ${client.notes}` : '+ Додати нотатки або травми'}
      </button>

      {/* Main Action Card (Setform-style) */}
      <div className="card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Наступний запис
            </p>
            <p className="text-sm font-bold">
              {nextSession
                ? `${formatShortDateUk(nextSession.date)}, ${nextSession.startTime}`
                : 'Немає запланованих'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onBookSessionForClient(client)}
            className="btn-secondary min-h-10 px-3 text-xs"
          >
            <CalendarPlus className="h-4 w-4" />
            Записати
          </button>
        </div>

        <button
          type="button"
          onClick={handleStartWorkoutNow}
          className="btn-primary w-full text-base"
        >
          <Play className="h-5 w-5" />
          Почати тренування
        </button>
      </div>

      {/* Drafts row */}
      <button
        type="button"
        onClick={() => setDraftsOpen(true)}
        className="card flex min-h-13 w-full items-center justify-between px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2.5">
          <FileText className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
          <span className="text-sm font-semibold">Чернетки</span>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            готові дні тренувань і шаблони
          </span>
        </div>
        <ChevronRight className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
      </button>

      {/* Sub-tabs: Тренування · Прогрес · Оплати */}
      <div
        className="grid grid-cols-3 gap-1 rounded-2xl border p-1"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {(
          [
            ['workouts', 'Тренування'],
            ['progress', 'Прогрес'],
            ['payments', 'Оплати'],
          ] as const
        ).map(([id, label]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className="min-h-11 rounded-xl text-sm font-semibold transition-colors"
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

      {/* Tab Content: Тренування */}
      {subTab === 'workouts' && (
        <div className="space-y-3">
          {workoutLogs.length === 0 ? (
            <EmptyState
              title="Тут поки порожньо"
              description="Після першого тренування тут з’явиться його картка з вагами та підходами."
              action={
                <button type="button" onClick={handleStartWorkoutNow} className="btn-secondary">
                  <Plus className="h-4 w-4" /> Внести тренування
                </button>
              }
            />
          ) : (
            <>
              {workoutLogs.map((log) => (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => onOpenWorkoutLog(log.id)}
                  className="card flex w-full items-center justify-between p-4 text-left"
                >
                  <div>
                    <p className="text-sm font-bold">
                      {formatShortDateUk(log.date)}
                      {log.title ? ` · ${log.title}` : ''}
                    </p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {log.exercises.length > 0
                        ? log.exercises
                            .slice(0, 3)
                            .map((ex) => `${ex.name} (${ex.sets.length})`)
                            .join(' · ')
                        : 'Без вправ'}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>
              ))}
              <button
                type="button"
                onClick={handleStartWorkoutNow}
                className="btn-secondary w-full"
              >
                <Plus className="h-4 w-4" /> Внести минуле або нове тренування
              </button>
            </>
          )}
        </div>
      )}

      {/* Tab Content: Прогрес */}
      {subTab === 'progress' && (
        <div className="space-y-3">
          <div className="inline-flex rounded-xl border p-1" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setProgressTab('measurements')}
              className="min-h-10 rounded-lg px-4 text-sm font-semibold"
              style={{
                backgroundColor: progressTab === 'measurements' ? 'var(--accent)' : 'transparent',
                color: progressTab === 'measurements' ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              Параметри
            </button>
            <button
              type="button"
              onClick={() => setProgressTab('exercises')}
              className="min-h-10 rounded-lg px-4 text-sm font-semibold"
              style={{
                backgroundColor: progressTab === 'exercises' ? 'var(--accent)' : 'transparent',
                color: progressTab === 'exercises' ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              Вправи
            </button>
          </div>

          {progressTab === 'measurements' && (
            <div className="space-y-3">
              {weightChartPoints.length >= 2 && (
                <div className="card p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Динаміка ваги
                  </p>
                  <LineSparkline points={weightChartPoints} unit="кг" />
                </div>
              )}

              {measurements.length === 0 ? (
                <EmptyState
                  title="Ще немає замірів"
                  description="Запиши вагу або обхвати — наступного разу тут буде видно різницю."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMeasurement(null);
                        setMeasureOpen(true);
                      }}
                      className="btn-primary"
                    >
                      <Plus className="h-4 w-4" /> Заміри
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
                    <Plus className="h-4 w-4" /> Додати заміри
                  </button>
                  {measurements.map((m) => {
                    const d = deltas[m.id];
                    return (
                      <div key={m.id} className="card space-y-2 p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold">{formatNumericDate(m.date)}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMeasurement(m);
                                setMeasureOpen(true);
                              }}
                              aria-label="Редагувати замір"
                              className="flex h-9 w-9 items-center justify-center rounded-xl"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => db.measurements.delete(m.id)}
                              aria-label="Видалити замір"
                              className="flex h-9 w-9 items-center justify-center rounded-xl"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Trash2 className="h-4 w-4" />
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
                                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  {label}
                                </p>
                                <p className="text-sm font-bold">
                                  {val} {unit}
                                </p>
                                {typeof diff === 'number' && diff !== 0 && (
                                  <p
                                    className="text-[11px] font-semibold"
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

          {progressTab === 'exercises' && (
            <div className="space-y-2.5">
              {uniqueExercises.length === 0 ? (
                <EmptyState
                  title="Ще немає записаних вправ"
                  description="Графік з'явиться, коли вправу буде записано хоча б двічі."
                />
              ) : (
                uniqueExercises.map((ex) => (
                  <button
                    key={ex.name}
                    type="button"
                    onClick={() => setSelectedExercise(ex.name)}
                    className="card flex w-full items-center justify-between p-4 text-left"
                  >
                    <div>
                      <p className="text-sm font-bold">{ex.name}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Записано {ex.count} раз(ів)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="pill-completed rounded-full px-3 py-1 text-xs font-bold">
                        макс {ex.maxWeight} кг
                      </span>
                      <ChevronRight className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Оплати */}
      {subTab === 'payments' && (
        <div className="space-y-3">
          <div className="card flex items-center justify-between p-4">
            <span className="text-sm font-semibold">Базова ціна за тренування</span>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="text-sm font-bold underline"
            >
              {client.rate > 0 ? formatMoney(client.rate, currency) : 'вказати'}
            </button>
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              title="Ще немає сесій"
              description="Запиши клієнта в розклад, щоб відстежувати оплату кожного тренування."
            />
          ) : (
            <div className="card divide-y" style={{ borderColor: 'var(--border)' }}>
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 px-4 py-3"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {formatShortDateUk(s.date)} · {s.startTime} · {SESSION_TYPE_LABELS[s.sessionType]}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {SESSION_STATUS_LABELS[s.status]} · {formatMoney(s.price, currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePaid(s.id, s.isPaid)}
                    className={`flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
                      s.isPaid ? 'pill-completed' : 'pill-planned'
                    }`}
                  >
                    {s.isPaid ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> Оплачено
                      </>
                    ) : (
                      <>
                        <Circle className="h-4 w-4" /> Не оплачено
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ClientFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingClient={client}
        currency={currency}
      />

      <MeasurementFormModal
        open={measureOpen}
        onClose={() => {
          setMeasureOpen(false);
          setEditingMeasurement(null);
        }}
        clientId={client.id}
        editingMeasurement={editingMeasurement}
      />

      <DraftsModal
        open={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        clientId={client.id}
        clientName={client.name}
        onAppliedToWorkout={onOpenWorkoutLog}
      />

      <Modal
        open={Boolean(selectedExercise)}
        onClose={() => setSelectedExercise(null)}
        title={selectedExercise ?? ''}
      >
        <div className="space-y-4">
          {exerciseHistory.length >= 2 ? (
            <LineSparkline
              points={exerciseHistory.map((p) => ({
                label: formatShortDateUk(p.date),
                value: p.maxWeight,
              }))}
              unit="кг"
            />
          ) : (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Графік з'явиться, коли вправу буде записано хоча б двічі.
            </p>
          )}
          <div className="space-y-2">
            {[...exerciseHistory].reverse().map((pt, idx) => (
              <div key={`${pt.date}-${idx}`} className="card-subtle p-3">
                <div className="flex justify-between text-sm font-bold">
                  <span>{formatShortDateUk(pt.date)}</span>
                  <span>
                    макс {pt.maxWeight} кг × {pt.bestSetReps}
                  </span>
                </div>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {pt.sets.map((s) => `${s.weight}×${s.reps}`).join(', ')}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
