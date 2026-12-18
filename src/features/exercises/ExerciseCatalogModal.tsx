import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { db, newId } from '../../db/database';
import { normalizeExerciseName } from '../../domain/calculations';
import { MUSCLE_GROUPS, type ExerciseCatalogItem } from '../../types';
import { EmptyState, Modal } from '../../components/ui';

interface ExerciseCatalogModalProps {
  open: boolean;
  onClose: () => void;
}

const STARTER_EXERCISES: { name: string; muscleGroup: string; info: string }[] = [
  {
    name: 'Присідання зі штангою',
    muscleGroup: 'Ноги / Сідниці',
    info: 'Квадрицепси, великі сідничні, кор. Коліна у напрямку носків, нейтральна спина, опускання до паралелі.',
  },
  {
    name: 'Румунська тяга',
    muscleGroup: 'Ноги / Сідниці',
    info: 'Задня поверхня стегна, сідниці, розгиначі спини. Відведення таза назад, штанга вздовж ніг, м’які коліна.',
  },
  {
    name: 'Ягодичний місток',
    muscleGroup: 'Ноги / Сідниці',
    info: 'Великі сідничні, задня поверхня стегна. Підкрутити таз у верхній точці, не перегинати поперек.',
  },
  {
    name: 'Болгарські випади',
    muscleGroup: 'Ноги / Сідниці',
    info: 'Сідниці, квадрицепси, стабілізатори. Легкий нахил корпусу вперед, опора на повну стопу.',
  },
  {
    name: 'Тяга верхнього блоку',
    muscleGroup: 'Спина',
    info: 'Найширші м’язи спини, біцепс. Опустити плечі, тягнути лікті вниз до верхньої частини грудей.',
  },
  {
    name: 'Тяга горизонтального блоку',
    muscleGroup: 'Спина',
    info: 'Середина спини, ромбоподібні, найширші. Зведення лопаток без розгойдування корпусу.',
  },
  {
    name: 'Жим гантелей лежачи',
    muscleGroup: 'Груди',
    info: 'Великі грудні, передні дельти, трицепс. Лопатки зведені, лікті під кутом ~45° до корпусу.',
  },
  {
    name: 'Жим гантелей сидячи',
    muscleGroup: 'Плечі',
    info: 'Передні й середні дельти, трицепс. Напружений кор, жим по легкій дузі без прогину в попереку.',
  },
  {
    name: 'Розгинання на трицепс у блоці',
    muscleGroup: 'Руки',
    info: 'Трицепс. Лікті зафіксовані біля корпусу, повне контрольоване розгинання вниз.',
  },
  {
    name: 'Скручування на прес',
    muscleGroup: 'Кор',
    info: 'Прямий м’яз живота. Скручування ребер до таза на видиху без ривків шиєю.',
  },
];

export async function addExerciseToCatalog(
  name: string,
  muscleGroup?: string,
  info?: string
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
    info: info?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  await db.exerciseCatalog.add(item);
  return { ok: true, item };
}

export function ExerciseCatalogContent() {
  const [name, setName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<string>('');
  const [info, setInfo] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingGroup, setEditingGroup] = useState('');
  const [editingInfo, setEditingInfo] = useState('');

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
        (item.muscleGroup?.toLowerCase().includes(q) ?? false) ||
        (item.info?.toLowerCase().includes(q) ?? false)
    );
  }, [catalog, search]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await addExerciseToCatalog(name, muscleGroup, info);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setName('');
    setInfo('');
  };

  const handleSeedStarters = async () => {
    for (const ex of STARTER_EXERCISES) {
      await addExerciseToCatalog(ex.name, ex.muscleGroup, ex.info);
    }
  };

  const startEdit = (item: ExerciseCatalogItem) => {
    setEditingId(item.id);
    setEditingName(item.name);
    setEditingGroup(item.muscleGroup ?? '');
    setEditingInfo(item.info ?? '');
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
      info: editingInfo.trim() || undefined,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        Додай сюди вправи один раз із описом м'язів та техніки — вони з’являться у пошуковому
        списку в щоденнику тренування та чернетках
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
          <select
            className="input-field text-sm"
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
          <textarea
            rows={2}
            className="input-field resize-none text-sm"
            placeholder="Інформація: які м'язи працюють, правильна техніка виконання…"
            value={info}
            onChange={(e) => setInfo(e.target.value)}
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="btn-primary w-full text-sm"
          >
            <Plus className="h-4 w-4" />
            Додати вправу
          </button>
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
            description="Додай свої вправи вище або завантаж базовий стартовий набір із технікою в 1 тап."
            action={
              <button type="button" onClick={handleSeedStarters} className="btn-secondary text-xs">
                <Plus className="h-4 w-4" strokeWidth={1.5} />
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
                  className="card-subtle flex items-start justify-between gap-2 px-3 py-2.5"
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
                      <select
                        className="input-field min-h-10 text-xs"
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
                      <textarea
                        rows={2}
                        className="input-field resize-none text-xs"
                        placeholder="Інформація: м'язи та техніка виконання…"
                        value={editingInfo}
                        onChange={(e) => setEditingInfo(e.target.value)}
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={saveEdit}
                          aria-label="Зберегти"
                          className="btn-primary min-h-10 px-4 text-xs"
                        >
                          <Check className="h-4 w-4" /> Зберегти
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
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">{item.name}</p>
                        {item.muscleGroup && (
                          <p className="text-[11px] font-medium" style={{ color: 'var(--accent-strong)' }}>
                            {item.muscleGroup}
                          </p>
                        )}
                        {item.info && (
                          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                            {item.info}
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
  );
}

export function ExerciseCatalogModal({ open, onClose }: ExerciseCatalogModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Налаштування · Довідник вправ">
      <ExerciseCatalogContent />
    </Modal>
  );
}
