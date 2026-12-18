import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Edit3, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { db, newId } from '../../db/database';
import { normalizeExerciseName } from '../../domain/calculations';
import { MUSCLE_GROUPS, type ExerciseCatalogItem } from '../../types';
import { EmptyState, Modal } from '../../components/ui';

interface ExerciseCatalogModalProps {
  open: boolean;
  onClose: () => void;
}

const STARTER_EXERCISES: { name: string; muscleGroup: string }[] = [
  { name: 'Присідання зі штангою', muscleGroup: 'Ноги / Сідниці' },
  { name: 'Румунська тяга', muscleGroup: 'Ноги / Сідниці' },
  { name: 'Ягодичний місток', muscleGroup: 'Ноги / Сідниці' },
  { name: 'Болгарські випади', muscleGroup: 'Ноги / Сідниці' },
  { name: 'Тяга верхнього блоку', muscleGroup: 'Спина' },
  { name: 'Тяга горизонтального блоку', muscleGroup: 'Спина' },
  { name: 'Жим гантелей лежачи', muscleGroup: 'Груди' },
  { name: 'Жим гантелей сидячи', muscleGroup: 'Плечі' },
  { name: 'Розгинання на трицепс у блоці', muscleGroup: 'Руки' },
  { name: 'Скручування на прес', muscleGroup: 'Кор' },
];

export async function addExerciseToCatalog(
  name: string,
  muscleGroup?: string
): Promise<{ ok: true; item: ExerciseCatalogItem } | { ok: false; error: string }> {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, error: 'Введи назву вправи.' };

  const normalized = normalizeExerciseName(trimmed);
  const all = await db.exerciseCatalog.toArray();
  if (all.some((item) => normalizeExerciseName(item.name) === normalized)) {
    return { ok: false, error: 'Така вправа вже є у довіднику.' };
  }

  const item: ExerciseCatalogItem = {
    id: newId(),
    name: trimmed,
    muscleGroup: muscleGroup || undefined,
    createdAt: new Date().toISOString(),
  };
  await db.exerciseCatalog.add(item);
  return { ok: true, item };
}

export function ExerciseCatalogModal({ open, onClose }: ExerciseCatalogModalProps) {
  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<string>('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingGroup, setEditingGroup] = useState('');

  const catalog = useLiveQuery(
    () => db.exerciseCatalog.orderBy('name').toArray(),
    [],
    []
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.muscleGroup?.toLowerCase().includes(q) ?? false)
    );
  }, [catalog, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await addExerciseToCatalog(name, muscleGroup);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setName('');
  };

  const handleSeedStarters = async () => {
    for (const ex of STARTER_EXERCISES) {
      await addExerciseToCatalog(ex.name, ex.muscleGroup);
    }
  };

  const startEdit = (item: ExerciseCatalogItem) => {
    setEditingId(item.id);
    setEditingName(item.name);
    setEditingGroup(item.muscleGroup ?? '');
    setError(null);
  };

  const saveEdit = async () => {
    if (!editingId) return;
    const trimmed = editingName.trim();
    if (!trimmed) return;
    const norm = normalizeExerciseName(trimmed);
    const duplicate = catalog.some(
      (item) => item.id !== editingId && normalizeExerciseName(item.name) === norm
    );
    if (duplicate) {
      setError('Вправа з такою назвою вже існує.');
      return;
    }
    await db.exerciseCatalog.update(editingId, {
      name: trimmed,
      muscleGroup: editingGroup || undefined,
    });
    setEditingId(null);
  };

  return (
    <Modal open={open} onClose={onClose} title="Налаштування · Довідник вправ">
      <div className="space-y-4">
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Додай сюди вправи один раз — вони з’являться у випадаючому списку в щоденнику
          тренування та чернетках.
        </p>

        {/* Add Exercise Form */}
        <form onSubmit={handleAdd} className="card-subtle space-y-2.5 p-3">
          {error && (
            <p
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
            >
              {error}
            </p>
          )}
          <input
            type="text"
            className="input-field"
            placeholder="Назва вправи (напр. Присідання зі штангою)"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
          <div className="flex gap-2">
            <select
              className="input-field flex-1 text-sm"
              value={muscleGroup}
              onChange={(e) => setMuscleGroup(e.target.value)}
            >
              <option value="">Група м'язів (необов'язково)</option>
              {MUSCLE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!name.trim()}
              className="btn-primary shrink-0 px-4 text-sm"
            >
              <Plus className="h-4 w-4" />
              Додати
            </button>
          </div>
        </form>

        {/* Search when catalog has items */}
        {catalog.length > 4 && (
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              className="input-field pl-10 text-sm"
              placeholder="Пошук вправи…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}

        {/* List */}
        {catalog.length === 0 ? (
          <EmptyState
            title="Довідник вправ порожній"
            description="Додай свої вправи вище або завантаж базовий стартовий набір у 1 тап."
            action={
              <button type="button" onClick={handleSeedStarters} className="btn-secondary text-xs">
                <Sparkles className="h-4 w-4" />
                Додати базовий набір ({STARTER_EXERCISES.length})
              </button>
            }
          />
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Усього вправ: {catalog.length}
            </p>
            {filtered.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="card-subtle flex items-center justify-between gap-2 px-3 py-2.5"
                >
                  {isEditing ? (
                    <div className="flex flex-1 flex-col gap-2">
                      <input
                        type="text"
                        className="input-field min-h-10 text-sm"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        autoFocus
                      />
                      <div className="flex gap-2">
                        <select
                          className="input-field min-h-10 flex-1 text-xs"
                          value={editingGroup}
                          onChange={(e) => setEditingGroup(e.target.value)}
                        >
                          <option value="">Без групи</option>
                          {MUSCLE_GROUPS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={saveEdit}
                          aria-label="Зберегти"
                          className="btn-primary min-h-10 px-3"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Скасувати"
                          className="btn-secondary min-h-10 px-3"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{item.name}</p>
                        {item.muscleGroup && (
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {item.muscleGroup}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label="Редагувати вправу"
                          className="flex h-9 w-9 items-center justify-center rounded-xl"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => db.exerciseCatalog.delete(item.id)}
                          aria-label="Видалити вправу"
                          className="flex h-9 w-9 items-center justify-center rounded-xl"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
