import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, Play, Plus, Trash2 } from 'lucide-react';
import { db, newId } from '../../db/database';
import { draftToLoggedExercises } from '../../domain/calculations';
import { toDateKey } from '../../domain/dates';
import {
  DRAFT_STATUS_LABELS,
  type DraftExercise,
  type DraftStatus,
  type WorkoutDraft,
} from '../../types';
import { EmptyState, Modal } from '../../components/ui';

interface DraftsModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  clientName: string;
  onAppliedToWorkout: (workoutLogId: string) => void;
}

export function DraftsModal({
  open,
  onClose,
  clientId,
  clientName,
  onAppliedToWorkout,
}: DraftsModalProps) {
  const [view, setView] = useState<'client' | 'templates'>('client');
  const [editing, setEditing] = useState<WorkoutDraft | null>(null);
  const [creating, setCreating] = useState(false);

  const clientDrafts = useLiveQuery(
    () =>
      db.workoutDrafts
        .where('clientId')
        .equals(clientId)
        .reverse()
        .sortBy('updatedAt'),
    [clientId],
    []
  );

  const templates = useLiveQuery(
    () =>
      db.workoutDrafts
        .filter((d) => d.isTemplate)
        .reverse()
        .sortBy('updatedAt'),
    [],
    []
  );

  const handleApplyDraft = async (draft: WorkoutDraft) => {
    const logId = newId();
    await db.workoutLogs.add({
      id: logId,
      clientId,
      ownerType: 'client',
      date: toDateKey(),
      title: draft.title,
      exercises: draftToLoggedExercises(draft),
      updatedAt: new Date().toISOString(),
    });
    if (!draft.isTemplate) {
      await db.workoutDrafts.update(draft.id, {
        status: 'applied',
        updatedAt: new Date().toISOString(),
      });
    }
    onClose();
    onAppliedToWorkout(logId);
  };

  const handleSaveAsTemplate = async (draft: WorkoutDraft) => {
    await db.workoutDrafts.add({
      id: newId(),
      clientId: null,
      isTemplate: true,
      title: draft.title,
      status: 'ready',
      exercises: draft.exercises.map((ex) => ({ ...ex, id: newId() })),
      updatedAt: new Date().toISOString(),
    });
    setView('templates');
  };

  const handleCopyTemplateToClient = async (tpl: WorkoutDraft) => {
    await db.workoutDrafts.add({
      id: newId(),
      clientId,
      isTemplate: false,
      title: tpl.title,
      status: 'ready',
      exercises: tpl.exercises.map((ex) => ({ ...ex, id: newId() })),
      updatedAt: new Date().toISOString(),
    });
    setView('client');
  };

  const handleDelete = async (id: string) => {
    await db.workoutDrafts.delete(id);
  };

  if (creating || editing) {
    return (
      <DraftEditorModal
        open={open}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        clientId={view === 'templates' ? null : clientId}
        isTemplate={view === 'templates'}
        initialDraft={editing}
      />
    );
  }

  const list = view === 'client' ? clientDrafts : templates;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Чернетки · ${clientName}`}
      footer={
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="btn-primary w-full"
        >
          <Plus className="h-5 w-5" />
          {view === 'client' ? 'Нова чернетка' : 'Новий шаблон'}
        </button>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl p-1" style={{ backgroundColor: 'var(--surface-2)' }}>
        <button
          type="button"
          onClick={() => setView('client')}
          className="min-h-10 rounded-lg text-sm font-semibold"
          style={{
            backgroundColor: view === 'client' ? 'var(--surface)' : 'transparent',
            color: view === 'client' ? 'var(--text)' : 'var(--text-muted)',
          }}
        >
          Для клієнта ({clientDrafts.length})
        </button>
        <button
          type="button"
          onClick={() => setView('templates')}
          className="min-h-10 rounded-lg text-sm font-semibold"
          style={{
            backgroundColor: view === 'templates' ? 'var(--surface)' : 'transparent',
            color: view === 'templates' ? 'var(--text)' : 'var(--text-muted)',
          }}
        >
          Шаблони ({templates.length})
        </button>
      </div>

      {list.length === 0 ? (
        <EmptyState
          title={view === 'client' ? 'Немає чернеток' : 'Немає шаблонів'}
          description={
            view === 'client'
              ? 'Склади план вправ наперед і перенеси його в активне тренування в 1 тап.'
              : 'Збережи готову програму як шаблон («Ноги/сідниці», «Fullbody»), щоб копіювати клієнтам.'
          }
        />
      ) : (
        <div className="space-y-3">
          {list.map((draft) => (
            <div key={draft.id} className="card-subtle p-3.5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(draft)}
                  className="text-left"
                >
                  <p className="font-bold">{draft.title}</p>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {draft.exercises.length} вправ:{' '}
                    {draft.exercises
                      .slice(0, 3)
                      .map((e) => e.name)
                      .join(', ')}
                    {draft.exercises.length > 3 ? '…' : ''}
                  </p>
                </button>
                {!draft.isTemplate && (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      draft.status === 'ready'
                        ? 'pill-completed'
                        : draft.status === 'applied'
                        ? 'pill-self'
                        : 'pill-planned'
                    }`}
                  >
                    {DRAFT_STATUS_LABELS[draft.status]}
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleApplyDraft(draft)}
                  className="btn-primary flex-1 text-xs"
                >
                  <Play className="h-4 w-4" />
                  Перенести в тренування
                </button>
                {view === 'client' ? (
                  <button
                    type="button"
                    onClick={() => handleSaveAsTemplate(draft)}
                    className="btn-secondary text-xs"
                    title="Зберегти як загальний шаблон"
                  >
                    <Copy className="h-4 w-4" />
                    Шаблон
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCopyTemplateToClient(draft)}
                    className="btn-secondary text-xs"
                  >
                    <Copy className="h-4 w-4" />
                    Копіювати
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(draft.id)}
                  aria-label="Видалити чернетку"
                  className="btn-secondary px-3"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

interface DraftEditorModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string | null;
  isTemplate: boolean;
  initialDraft: WorkoutDraft | null;
}

function DraftEditorModal({
  open,
  onClose,
  clientId,
  isTemplate,
  initialDraft,
}: DraftEditorModalProps) {
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [status, setStatus] = useState<DraftStatus>(initialDraft?.status ?? 'ready');
  const [exercises, setExercises] = useState<DraftExercise[]>(
    initialDraft?.exercises ?? [
      { id: newId(), name: '', plannedSets: 3, targetReps: 10, targetWeight: undefined, instructions: '' },
    ]
  );

  const catalog = useLiveQuery(
    () => db.exerciseCatalog.orderBy('name').toArray(),
    [],
    []
  );

  const addExercise = () => {
    setExercises((prev) => [
      ...prev,
      { id: newId(), name: '', plannedSets: 3, targetReps: 10, targetWeight: undefined, instructions: '' },
    ]);
  };

  const updateEx = (id: string, patch: Partial<DraftExercise>) => {
    setExercises((prev) => prev.map((ex) => (ex.id === id ? { ...ex, ...patch } : ex)));
  };

  const removeEx = (id: string) => {
    setExercises((prev) => prev.filter((ex) => ex.id !== id));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    const cleanedExercises = exercises
      .map((ex) => ({
        ...ex,
        name: ex.name.trim(),
        plannedSets: Math.max(1, Number(ex.plannedSets) || 1),
        targetReps: Math.max(1, Number(ex.targetReps) || 1),
        targetWeight:
          ex.targetWeight !== undefined && Number.isFinite(Number(ex.targetWeight))
            ? Number(ex.targetWeight)
            : undefined,
        instructions: ex.instructions?.trim() || undefined,
      }))
      .filter((ex) => ex.name.length > 0);

    if (!cleanedTitle || cleanedExercises.length === 0) return;

    if (initialDraft) {
      await db.workoutDrafts.update(initialDraft.id, {
        title: cleanedTitle,
        status,
        exercises: cleanedExercises,
        updatedAt: new Date().toISOString(),
      });
    } else {
      await db.workoutDrafts.add({
        id: newId(),
        clientId,
        isTemplate,
        title: cleanedTitle,
        status,
        exercises: cleanedExercises,
        updatedAt: new Date().toISOString(),
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialDraft ? 'Редагувати чернетку' : isTemplate ? 'Новий шаблон' : 'Нова чернетка'}
      footer={
        <button
          type="submit"
          form="draft-editor-form"
          disabled={!title.trim() || exercises.every((e) => !e.name.trim())}
          className="btn-primary w-full"
        >
          Зберегти
        </button>
      }
    >
      <form id="draft-editor-form" onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Назва плану *
          </label>
          <input
            type="text"
            className="input-field"
            placeholder="Наприклад, День ніг / сідниць"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        {!isTemplate && (
          <div>
            <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Статус
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['draft', 'ready', 'applied'] as DraftStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatus(st)}
                  className="min-h-10 rounded-xl border text-xs font-semibold"
                  style={{
                    backgroundColor: status === st ? 'var(--accent)' : 'var(--surface-2)',
                    color: status === st ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: status === st ? 'var(--accent-strong)' : 'var(--border)',
                  }}
                >
                  {DRAFT_STATUS_LABELS[st]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Вправи
            </span>
            <button type="button" onClick={addExercise} className="btn-secondary min-h-9 px-3 text-xs">
              <Plus className="h-4 w-4" /> Додати вправу
            </button>
          </div>

          {exercises.map((ex, idx) => (
            <div key={ex.id} className="card-subtle space-y-2.5 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                  #{idx + 1}
                </span>
                {catalog.length > 0 ? (
                  <select
                    className="input-field flex-1"
                    value={ex.name}
                    onChange={(e) => updateEx(ex.id, { name: e.target.value })}
                  >
                    <option value="">Обери вправу…</option>
                    {ex.name && !catalog.some((c) => c.name === ex.name) && (
                      <option value={ex.name}>{ex.name}</option>
                    )}
                    {catalog.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    className="input-field flex-1"
                    placeholder="Спочатку додай вправи в Налаштуваннях або введи назву"
                    value={ex.name}
                    onChange={(e) => updateEx(ex.id, { name: e.target.value })}
                  />
                )}
                {exercises.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeEx(ex.id)}
                    aria-label="Видалити вправу"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Сетів
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    className="input-field"
                    value={ex.plannedSets}
                    onChange={(e) => updateEx(ex.id, { plannedSets: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Повт.
                  </label>
                  <input
                    type="number"
                    min="1"
                    className="input-field"
                    value={ex.targetReps}
                    onChange={(e) => updateEx(ex.id, { targetReps: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Вага, кг
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    className="input-field"
                    placeholder="—"
                    value={ex.targetWeight ?? ''}
                    onChange={(e) =>
                      updateEx(ex.id, {
                        targetWeight: e.target.value === '' ? undefined : Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <input
                type="text"
                className="input-field text-xs"
                placeholder="Інструкція / темп (необов'язково)"
                value={ex.instructions ?? ''}
                onChange={(e) => updateEx(ex.id, { instructions: e.target.value })}
              />
            </div>
          ))}
        </div>
      </form>
    </Modal>
  );
}
