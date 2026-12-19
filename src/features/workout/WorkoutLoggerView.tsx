import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  History,
  Info,
  Plus,
  Settings,
  Trash2,
} from 'lucide-react';
import { db, newId } from '../../db/database';
import {
  computeExerciseHistory,
  draftToLoggedExercises,
  findPreviousExerciseHint,
  normalizeExerciseName,
} from '../../domain/calculations';
import { formatNumericDate } from '../../domain/dates';
import type {
  Client,
  ExerciseCatalogItem,
  LoggedExercise,
  ScheduleEntry,
  WorkoutDraft,
  WorkoutLog,
  WorkoutSet,
} from '../../types';
import { EmptyState, LineSparkline, Modal } from '../../components/ui';
import { ExerciseSearchDropdown } from '../../components/ExerciseSearchDropdown';

export interface ActiveWorkoutContext {
  scheduleEntryId?: string;
  workoutLogId?: string;
}

interface WorkoutLoggerViewProps {
  context: ActiveWorkoutContext;
  onClose: () => void;
  onSaveStatusChange: (status: 'saved' | 'saving') => void;
  onOpenExerciseCatalog: () => void;
}

export function WorkoutLoggerView({
  context,
  onClose,
  onSaveStatusChange,
  onOpenExerciseCatalog,
}: WorkoutLoggerViewProps) {
  const scheduleEntry = useLiveQuery<ScheduleEntry | undefined>(
    () =>
      context.scheduleEntryId
        ? db.scheduleEntries.get(context.scheduleEntryId)
        : Promise.resolve(undefined),
    [context.scheduleEntryId]
  );

  const directLog = useLiveQuery<WorkoutLog | undefined>(
    () =>
      context.workoutLogId
        ? db.workoutLogs.get(context.workoutLogId)
        : Promise.resolve(undefined),
    [context.workoutLogId]
  );

  const clients = useLiveQuery(() => db.clients.toArray(), [], []);
  const clientsById = useMemo(
    () => Object.fromEntries(clients.map((c) => [c.id, c])),
    [clients]
  );

  // Active participant index for Split/Trio sessions
  const [participantIndex, setParticipantIndex] = useState(0);
  const [resolvedLogId, setResolvedLogId] = useState<string | null>(
    context.workoutLogId ?? null
  );

  const activeOwnerType: 'client' | 'self' = scheduleEntry
    ? scheduleEntry.ownerType
    : directLog?.ownerType ?? 'client';

  const participantClientIds: string[] = useMemo(() => {
    if (scheduleEntry && scheduleEntry.ownerType === 'client') {
      return scheduleEntry.clientIds;
    }
    if (directLog?.clientId) return [directLog.clientId];
    return [];
  }, [scheduleEntry, directLog]);

  const activeClientId: string | null =
    activeOwnerType === 'client'
      ? participantClientIds[participantIndex] ?? participantClientIds[0] ?? null
      : null;

  // Resolve or auto-create the WorkoutLog for the selected participant in a scheduled session
  useEffect(() => {
    if (!context.scheduleEntryId) {
      setResolvedLogId(context.workoutLogId ?? null);
      return;
    }
    if (!scheduleEntry) return;

    let cancelled = false;
    (async () => {
      const targetClientId =
        scheduleEntry.ownerType === 'client'
          ? scheduleEntry.clientIds[participantIndex] ?? scheduleEntry.clientIds[0] ?? null
          : null;

      const existing = await db.workoutLogs
        .where('scheduleEntryId')
        .equals(scheduleEntry.id)
        .filter((l) =>
          scheduleEntry.ownerType === 'self'
            ? l.ownerType === 'self'
            : l.clientId === targetClientId
        )
        .first();

      if (cancelled) return;
      if (existing) {
        setResolvedLogId(existing.id);
      } else {
        const id = newId();
        await db.workoutLogs.add({
          id,
          scheduleEntryId: scheduleEntry.id,
          clientId: targetClientId,
          ownerType: scheduleEntry.ownerType,
          date: scheduleEntry.date,
          startTime: scheduleEntry.startTime,
          endTime: scheduleEntry.endTime,
          title: scheduleEntry.title,
          exercises: [],
          updatedAt: new Date().toISOString(),
        });
        if (!cancelled) setResolvedLogId(id);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [context.scheduleEntryId, context.workoutLogId, scheduleEntry, participantIndex]);

  const activeLog = useLiveQuery<WorkoutLog | undefined>(
    () => (resolvedLogId ? db.workoutLogs.get(resolvedLogId) : Promise.resolve(undefined)),
    [resolvedLogId]
  );

  // Local editable buffer for instant typing + debounced autosave (NFR-06)
  const [date, setDate] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<LoggedExercise[]>([]);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  const [newExerciseName, setNewExerciseName] = useState('');
  const [pendingDuplicateName, setPendingDuplicateName] = useState<string | null>(null);
  const [draftPickerOpen, setDraftPickerOpen] = useState(false);
  const [historyExercise, setHistoryExercise] = useState<string | null>(null);
  const [expandedInfoId, setExpandedInfoId] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestPayloadRef = useRef<{
    id: string;
    date: string;
    title: string;
    notes: string;
    exercises: LoggedExercise[];
  } | null>(null);

  // Hydrate buffer whenever we switch to another log (e.g. switching Split/Trio client tab)
  useEffect(() => {
    if (!activeLog) return;
    if (loadedId === activeLog.id) return;

    // Flush previous log before switching
    if (dirtyRef.current && latestPayloadRef.current) {
      const p = latestPayloadRef.current;
      void db.workoutLogs.update(p.id, {
        date: p.date,
        title: p.title.trim() || undefined,
        notes: p.notes.trim() || undefined,
        exercises: p.exercises,
        updatedAt: new Date().toISOString(),
      });
      dirtyRef.current = false;
    }

    setDate(activeLog.date);
    setTitle(activeLog.title ?? '');
    setNotes(activeLog.notes ?? '');
    setExercises(activeLog.exercises);
    setLoadedId(activeLog.id);
    setNewExerciseName('');
    onSaveStatusChange('saved');
  }, [activeLog, loadedId, onSaveStatusChange]);

  const scheduleAutosave = (next: {
    date: string;
    title: string;
    notes: string;
    exercises: LoggedExercise[];
  }) => {
    if (!resolvedLogId) return;
    dirtyRef.current = true;
    latestPayloadRef.current = { id: resolvedLogId, ...next };
    onSaveStatusChange('saving');

    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      const p = latestPayloadRef.current;
      if (!p) return;
      await db.workoutLogs.update(p.id, {
        date: p.date,
        title: p.title.trim() || undefined,
        notes: p.notes.trim() || undefined,
        exercises: p.exercises,
        updatedAt: new Date().toISOString(),
      });
      dirtyRef.current = false;
      onSaveStatusChange('saved');
    }, 350);
  };

  // Flush any pending edits on unmount
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (dirtyRef.current && latestPayloadRef.current) {
        const p = latestPayloadRef.current;
        void db.workoutLogs.update(p.id, {
          date: p.date,
          title: p.title.trim() || undefined,
          notes: p.notes.trim() || undefined,
          exercises: p.exercises,
          updatedAt: new Date().toISOString(),
        });
        dirtyRef.current = false;
      }
      onSaveStatusChange('saved');
    };
  }, [onSaveStatusChange]);

  // All logs for previous-weight hints & autocomplete suggestions
  const allOwnerLogs = useLiveQuery(
    () =>
      activeOwnerType === 'self'
        ? db.workoutLogs.where('ownerType').equals('self').toArray()
        : activeClientId
        ? db.workoutLogs.where('clientId').equals(activeClientId).toArray()
        : Promise.resolve([] as WorkoutLog[]),
    [activeOwnerType, activeClientId],
    []
  );

  const catalog = useLiveQuery(
    () => db.exerciseCatalog.orderBy('name').toArray(),
    [],
    []
  );

  const catalogByNormalizedName = useMemo(() => {
    const map = new Map<string, ExerciseCatalogItem>();
    for (const item of catalog) {
      map.set(normalizeExerciseName(item.name), item);
    }
    return map;
  }, [catalog]);

  // Client drafts & global templates for 1-tap apply inside active session
  const availableDrafts = useLiveQuery(
    () =>
      db.workoutDrafts
        .filter((d) =>
          activeOwnerType === 'client' && activeClientId
            ? d.clientId === activeClientId || d.isTemplate
            : d.isTemplate
        )
        .reverse()
        .sortBy('updatedAt'),
    [activeOwnerType, activeClientId],
    []
  );

  const updateExercises = (updater: (prev: LoggedExercise[]) => LoggedExercise[]) => {
    setExercises((prev) => {
      const next = updater(prev);
      scheduleAutosave({ date, title, notes, exercises: next });
      return next;
    });
  };

  const commitAddExercise = (cleaned: string) => {
    const hint = findPreviousExerciseHint(
      allOwnerLogs,
      cleaned,
      activeOwnerType,
      activeClientId,
      resolvedLogId ?? undefined,
      date || undefined
    );

    const initialSet: WorkoutSet = {
      id: newId(),
      weight: hint?.weight ?? 0,
      reps: hint?.reps ?? 10,
    };

    updateExercises((prev) => [
      { id: newId(), name: cleaned, sets: [initialSet] },
      ...prev,
    ]);
    setNewExerciseName('');
  };

  const handleAddExercise = (nameOverride?: string) => {
    const cleaned = (nameOverride ?? newExerciseName).trim();
    if (!cleaned) return;

    const normalized = normalizeExerciseName(cleaned);
    const alreadyExists = exercises.some(
      (ex) => normalizeExerciseName(ex.name) === normalized
    );
    if (alreadyExists) {
      setPendingDuplicateName(cleaned);
      return;
    }

    commitAddExercise(cleaned);
  };

  // FR-WL-03: +1 підхід clones last set (or previous-session hint if empty) in 1 tap
  const handleAddSet = (exerciseId: string) => {
    updateExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        const hint = !last
          ? findPreviousExerciseHint(
              allOwnerLogs,
              ex.name,
              activeOwnerType,
              activeClientId,
              resolvedLogId ?? undefined,
              date || undefined
            )
          : null;
        const nextSet: WorkoutSet = {
          id: newId(),
          weight: last ? last.weight : hint?.weight ?? 0,
          reps: last ? last.reps : hint?.reps ?? 10,
        };
        return { ...ex, sets: [...ex.sets, nextSet] };
      })
    );
  };

  const handleUpdateSet = (
    exerciseId: string,
    setId: string,
    patch: Partial<WorkoutSet>
  ) => {
    updateExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        };
      })
    );
  };

  const handleRemoveSet = (exerciseId: string, setId: string) => {
    updateExercises((prev) =>
      prev.map((ex) =>
        ex.id === exerciseId
          ? { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }
          : ex
      )
    );
  };

  const handleRemoveExercise = (exerciseId: string) => {
    updateExercises((prev) => prev.filter((ex) => ex.id !== exerciseId));
  };

  const handleApplyDraft = async (draft: WorkoutDraft) => {
    const imported = draftToLoggedExercises(draft);
    updateExercises((prev) => [...imported, ...prev]);
    if (!draft.isTemplate) {
      await db.workoutDrafts.update(draft.id, {
        status: 'applied',
        updatedAt: new Date().toISOString(),
      });
    }
    setDraftPickerOpen(false);
  };

  const handleMarkSessionDone = async () => {
    if (!scheduleEntry) return;
    await db.scheduleEntries.update(scheduleEntry.id, { status: 'completed' });
  };

  const handleDeleteLog = async () => {
    if (!resolvedLogId) return;
    dirtyRef.current = false;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    await db.workoutLogs.delete(resolvedLogId);
    onClose();
  };

  const exerciseHistory = useMemo(() => {
    if (!historyExercise) return [];
    return computeExerciseHistory(allOwnerLogs, historyExercise);
  }, [allOwnerLogs, historyExercise]);

  const activeClient: Client | undefined = activeClientId
    ? clientsById[activeClientId]
    : undefined;

  const headerTitle =
    activeOwnerType === 'self'
      ? title || 'Моє тренування'
      : scheduleEntry?.sessionType === 'strength'
      ? title || scheduleEntry.title || 'Силове тренування'
      : activeClient?.name ?? 'Тренування';

  const inputPreviewHint = useMemo(() => {
    if (!newExerciseName.trim()) return null;
    return findPreviousExerciseHint(
      allOwnerLogs,
      newExerciseName,
      activeOwnerType,
      activeClientId,
      resolvedLogId ?? undefined,
      date || undefined
    );
  }, [newExerciseName, allOwnerLogs, activeOwnerType, activeClientId, resolvedLogId, date]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Top Bar (Mobile-first 2 rows: clean title+date/time without wrapping, then actions) */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Назад"
            className="btn-secondary h-10 w-10 shrink-0 px-0"
          >
            <ArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-medium leading-tight">{headerTitle}</h1>
            <p
              className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {date && <span className="whitespace-nowrap">{formatNumericDate(date)}</span>}
              {scheduleEntry && (
                <span className="whitespace-nowrap">
                  · {scheduleEntry.startTime}–{scheduleEntry.endTime}
                </span>
              )}
            </p>
          </div>
        </div>

        <div
          className={`grid gap-2 ${
            scheduleEntry && scheduleEntry.status !== 'completed' ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {scheduleEntry && scheduleEntry.status !== 'completed' && (
            <button
              type="button"
              onClick={handleMarkSessionDone}
              className="btn-primary text-sm"
            >
              <CheckCircle2 className="h-4 w-4" />
              Завершити
            </button>
          )}
          <button
            type="button"
            onClick={() => setDraftPickerOpen(true)}
            className="btn-secondary text-sm"
          >
            <FileText className="h-4 w-4" />
            Підтягнути чернетку
          </button>
        </div>
      </div>

      {/* Split / Trio Participant Switcher */}
      {participantClientIds.length > 1 && (
        <div
          className="segmented grid gap-1"
          style={{
            gridTemplateColumns: `repeat(${participantClientIds.length}, minmax(0, 1fr))`,
          }}
        >
          {participantClientIds.map((cId, idx) => {
            const active = idx === participantIndex;
            const cName = clientsById[cId]?.name ?? `Клієнт ${idx + 1}`;
            return (
              <button
                key={cId}
                type="button"
                onClick={() => setParticipantIndex(idx)}
                className="segmented-item truncate px-2 text-sm"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-muted)',
                }}
              >
                {cName}
              </button>
            );
          })}
        </div>
      )}

      {/* Session Meta (Date only for standalone logs + Focus title) */}
      <div
        className={`card grid gap-2.5 p-3 ${
          scheduleEntry ? 'grid-cols-1' : 'grid-cols-2'
        }`}
      >
        {!scheduleEntry && (
          <div>
            <label
              className="mb-1 block text-[11px] font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              Дата
            </label>
            <input
              type="date"
              className="input-field min-h-10 text-sm"
              value={date}
              onChange={(e) => {
                const nextDate = e.target.value;
                setDate(nextDate);
                scheduleAutosave({ date: nextDate, title, notes, exercises });
              }}
            />
          </div>
        )}
        <div>
          <label
            className="mb-1 block text-[11px] font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            Фокус / назва тренування
          </label>
          <input
            type="text"
            className="input-field min-h-10 text-sm"
            placeholder="Наприклад, Ноги / Сідниці"
            value={title}
            onChange={(e) => {
              const nextTitle = e.target.value;
              setTitle(nextTitle);
              scheduleAutosave({ date, title: nextTitle, notes, exercises });
            }}
          />
        </div>
      </div>

      {/* Add Exercise Dropdown (from Exercise Catalog) */}
      <div className="card space-y-2.5 p-3.5">
        {catalog.length === 0 ? (
          <div className="flex flex-col items-center gap-2.5 py-2 text-center">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Список вправ ще порожній. Додай вправи у довіднику в Налаштуваннях, щоб обирати їх
              зі списку.
            </p>
            <button
              type="button"
              onClick={onOpenExerciseCatalog}
              className="btn-primary text-xs"
            >
              <Settings className="h-4 w-4" />
              Відкрити довідник вправ
            </button>
          </div>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddExercise();
              }}
              className="flex gap-2"
            >
              <ExerciseSearchDropdown
                catalog={catalog}
                value={newExerciseName}
                onChange={setNewExerciseName}
                placeholder="Пошук або вибір вправи…"
              />
              <button
                type="submit"
                disabled={!newExerciseName.trim()}
                aria-label="Додати обрану вправу"
                className="btn-primary shrink-0 px-3.5"
              >
                <Plus className="h-5 w-5" />
              </button>
            </form>

            {inputPreviewHint && (
              <p className="text-xs font-semibold" style={{ color: 'var(--accent-strong)' }}>
                Минулого разу ({formatNumericDate(inputPreviewHint.date)}): {inputPreviewHint.weight}{' '}
                кг × {inputPreviewHint.reps} повт.
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onOpenExerciseCatalog}
                className="text-xs font-semibold underline"
                style={{ color: 'var(--text-muted)' }}
              >
                + Керувати списком вправ
              </button>
            </div>
          </>
        )}
      </div>

      {/* Logged Exercises List */}
      {exercises.length === 0 ? (
        <EmptyState
          title="Додай першу вправу"
          description="Введи назву вправи вище або підтягни готовий план кнопкою «Чернетка»."
        />
      ) : (
        <div className="space-y-3">
          {exercises.map((ex) => {
            const hint = findPreviousExerciseHint(
              allOwnerLogs,
              ex.name,
              activeOwnerType,
              activeClientId,
              resolvedLogId ?? undefined,
              date || undefined
            );
            const catalogMeta = catalogByNormalizedName.get(normalizeExerciseName(ex.name));
            const infoOpen = expandedInfoId === ex.id;

            return (
              <div key={ex.id} className="card space-y-2.5 p-3.5">
                {/* Exercise Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setHistoryExercise(ex.name)}
                      className="flex items-center gap-1.5 text-left text-base font-medium"
                    >
                      <span className="truncate">{ex.name}</span>
                      <History
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.5}
                        style={{ color: 'var(--text-muted)' }}
                      />
                    </button>
                    {hint && (
                      <p
                        className="mt-0.5 text-xs"
                        style={{ color: 'var(--accent-strong)' }}
                      >
                        Минулого разу (<span className="num">{formatNumericDate(hint.date)}</span>):{' '}
                        <span className="num font-medium">
                          {hint.weight} кг × {hint.reps}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setExpandedInfoId(infoOpen ? null : ex.id)}
                      aria-label="Інформація про вправу та техніку"
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: infoOpen ? 'var(--accent)' : 'transparent',
                        color: infoOpen ? 'var(--accent-text)' : 'var(--text-muted)',
                      }}
                    >
                      <Info className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveExercise(ex.id)}
                      aria-label="Видалити вправу"
                      className="flex h-9 w-9 items-center justify-center rounded-xl"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {infoOpen && (
                  <div className="card-subtle space-y-1.5 p-2.5 text-xs leading-relaxed">
                    {catalogMeta?.muscleGroup && (
                      <p className="font-bold" style={{ color: 'var(--accent-strong)' }}>
                        {catalogMeta.muscleGroup}
                      </p>
                    )}
                    {catalogMeta?.info ? (
                      <p style={{ color: 'var(--text-muted)' }}>{catalogMeta.info}</p>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span style={{ color: 'var(--text-muted)' }}>
                          Опис м'язів і техніки ще не додано.
                        </span>
                        <button
                          type="button"
                          onClick={onOpenExerciseCatalog}
                          className="shrink-0 font-bold underline"
                        >
                          Додати
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Column labels */}
                <div
                  className="grid grid-cols-[28px_1fr_1fr_36px] gap-2 px-1 text-[11px] font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>#</span>
                  <span>Вага, кг</span>
                  <span>Повт.</span>
                  <span />
                </div>

                {/* Set Rows */}
                <div className="space-y-2">
                  {ex.sets.map((s, idx) => (
                    <div key={s.id} className="space-y-1.5">
                      <div className="grid grid-cols-[28px_1fr_1fr_36px] items-center gap-2">
                        <span
                          className="num text-center text-xs"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {idx + 1}
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          inputMode="decimal"
                          aria-label={`Підхід ${idx + 1}, вага`}
                          className="input-field num min-h-11 px-2.5 text-center font-medium"
                          value={s.weight === 0 ? '' : s.weight}
                          placeholder="0"
                          onChange={(e) =>
                            handleUpdateSet(ex.id, s.id, {
                              weight: e.target.value === '' ? 0 : Number(e.target.value),
                            })
                          }
                        />
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          aria-label={`Підхід ${idx + 1}, повторення`}
                          className="input-field num min-h-11 px-2.5 text-center font-medium"
                          value={s.reps === 0 ? '' : s.reps}
                          placeholder="0"
                          onChange={(e) =>
                            handleUpdateSet(ex.id, s.id, {
                              reps: e.target.value === '' ? 0 : Number(e.target.value),
                            })
                          }
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveSet(ex.id, s.id)}
                          aria-label="Видалити підхід"
                          className="flex h-9 w-9 items-center justify-center rounded-lg"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>

                      <input
                        type="text"
                        className="input-field min-h-9 py-1 text-xs"
                        placeholder="Коментар до підходу (напр. легко, RPE 9)"
                        value={s.comment ?? ''}
                        onChange={(e) =>
                          handleUpdateSet(ex.id, s.id, {
                            comment: e.target.value || undefined,
                          })
                        }
                      />
                    </div>
                  ))}
                </div>

                {/* 1-tap +1 підхід */}
                <button
                  type="button"
                  onClick={() => handleAddSet(ex.id)}
                  className="btn-secondary min-h-11 w-full text-sm"
                >
                  <Plus className="h-4 w-4" />
                  +1 підхід
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Overall Session Notes */}
      <div className="card space-y-1.5 p-3.5">
        <label className="block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Підсумковий коментар до тренування
        </label>
        <textarea
          rows={2}
          className="input-field resize-none text-sm"
          placeholder="Самопочуття, техніка, на що звернути увагу наступного разу…"
          value={notes}
          onChange={(e) => {
            const nextNotes = e.target.value;
            setNotes(nextNotes);
            scheduleAutosave({ date, title, notes: nextNotes, exercises });
          }}
        />
      </div>

      {!context.scheduleEntryId && (
        <button
          type="button"
          onClick={handleDeleteLog}
          className="btn-secondary w-full text-xs"
          style={{ color: 'var(--danger-text)' }}
        >
          <Trash2 className="h-4 w-4" />
          Видалити запис тренування
        </button>
      )}

      {/* Duplicate Exercise Confirmation Modal */}
      <Modal
        open={Boolean(pendingDuplicateName)}
        onClose={() => setPendingDuplicateName(null)}
        title="Вправа вже є в тренуванні"
      >
        <div className="space-y-4">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Вправа <strong style={{ color: 'var(--text)' }}>«{pendingDuplicateName}»</strong> вже
            додана в це тренування. Ви впевнені, що хочете додати її ще раз?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPendingDuplicateName(null)}
              className="btn-secondary"
            >
              Скасувати
            </button>
            <button
              type="button"
              onClick={() => {
                if (pendingDuplicateName) {
                  commitAddExercise(pendingDuplicateName);
                }
                setPendingDuplicateName(null);
              }}
              className="btn-primary"
            >
              Так, додати
            </button>
          </div>
        </div>
      </Modal>

      {/* Draft Picker Modal */}
      <Modal
        open={draftPickerOpen}
        onClose={() => setDraftPickerOpen(false)}
        title="Підтягнути з чернетки"
      >
        {availableDrafts.length === 0 ? (
          <EmptyState
            title="Немає чернеток або шаблонів"
            description="Створи чернетку в картці клієнта, щоб підтягувати план у тренування в 1 тап."
          />
        ) : (
          <div className="space-y-2.5">
            {availableDrafts.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => handleApplyDraft(d)}
                className="card-subtle flex w-full items-center justify-between gap-2 p-3.5 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {d.title} {d.isTemplate ? '(Шаблон)' : ''}
                  </p>
                  <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                    {d.exercises.map((e) => e.name).join(', ')}
                  </p>
                </div>
                <span className="pill-completed shrink-0 rounded-full px-3 py-1 text-xs font-bold">
                  Додати
                </span>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Exercise Progression History Modal */}
      <Modal
        open={Boolean(historyExercise)}
        onClose={() => setHistoryExercise(null)}
        title={historyExercise ?? ''}
      >
        <div className="space-y-4">
          {exerciseHistory.length >= 2 ? (
            <LineSparkline
              points={exerciseHistory.map((p) => ({
                label: formatNumericDate(p.date),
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
                  <span>{formatNumericDate(pt.date)}</span>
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
