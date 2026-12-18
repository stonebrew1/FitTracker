import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from '../../db/database';
import {
  CLIENT_BOOKING_MAX_TIME,
  CLIENT_BOOKING_MIN_TIME,
  findOverlappingSession,
  isWithinClientBookingHours,
} from '../../domain/calculations';
import { addMinutesToTime, timeToMinutes, toDateKey } from '../../domain/dates';
import {
  SESSION_REQUIRED_CLIENTS,
  SESSION_TYPE_LABELS,
  type Client,
  type ScheduleEntry,
  type SessionType,
} from '../../types';
import { Modal } from '../../components/ui';

interface BookingModalProps {
  open: boolean;
  onClose: () => void;
  currency: string;
  initialDate?: string;
  initialStartTime?: string;
  initialClient?: Client | null;
  editingEntry?: ScheduleEntry | null;
}

const SESSION_TYPES: SessionType[] = ['personal', 'split', 'trio', 'self'];
const SELF_DURATION_PRESETS = [45, 60, 90];

export function BookingModal({
  open,
  onClose,
  currency,
  initialDate,
  initialStartTime,
  initialClient,
  editingEntry,
}: BookingModalProps) {
  const clients = useLiveQuery(
    () =>
      db.clients
        .filter((c) => c.status !== 'archived')
        .sortBy('name'),
    [],
    []
  );

  const [sessionType, setSessionType] = useState<SessionType>('personal');
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>(['']);
  const [date, setDate] = useState(toDateKey());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [price, setPrice] = useState('');
  const [priceTouched, setPriceTouched] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const entriesForDate = useLiveQuery(
    () => db.scheduleEntries.where('date').equals(date).toArray(),
    [date],
    []
  );

  const clientsById = useMemo(
    () => Object.fromEntries(clients.map((c) => [c.id, c])),
    [clients]
  );

  const isSelf = sessionType === 'self';
  const computedClientEnd = startTime ? addMinutesToTime(startTime, 60) : '';
  const isOutOfHours = !isSelf && Boolean(startTime) && !isWithinClientBookingHours(startTime);

  const overlappingEntry = useMemo(() => {
    if (isSelf || !startTime) return null;
    return findOverlappingSession(entriesForDate, startTime, computedClientEnd, editingEntry?.id);
  }, [isSelf, entriesForDate, startTime, computedClientEnd, editingEntry?.id]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingEntry) {
      setSessionType(editingEntry.sessionType);
      const reqCount = SESSION_REQUIRED_CLIENTS[editingEntry.sessionType];
      const padded = Array.from({ length: reqCount }, (_, i) => editingEntry.clientIds[i] ?? '');
      setSelectedClientIds(padded);
      setDate(editingEntry.date);
      setStartTime(editingEntry.startTime);
      setEndTime(editingEntry.endTime);
      setPrice(editingEntry.price > 0 ? String(editingEntry.price) : '');
      setPriceTouched(true);
      setIsPaid(editingEntry.isPaid);
      setTitle(editingEntry.title ?? '');
    } else {
      setSessionType('personal');
      setSelectedClientIds([initialClient?.id ?? '']);
      setDate(initialDate ?? toDateKey());
      const start = initialStartTime ?? '10:00';
      setStartTime(start);
      setEndTime(addMinutesToTime(start, 60));
      setPrice(initialClient && initialClient.rate > 0 ? String(initialClient.rate) : '');
      setPriceTouched(false);
      setIsPaid(true);
      setTitle('');
    }
  }, [open, editingEntry, initialDate, initialStartTime, initialClient]);

  // Keep client session endTime locked to startTime + 60 min
  useEffect(() => {
    if (!open || isSelf || !startTime) return;
    setEndTime(addMinutesToTime(startTime, 60));
  }, [open, isSelf, startTime]);

  const handleSelectType = (nextType: SessionType) => {
    setSessionType(nextType);
    setError(null);
    const needed = SESSION_REQUIRED_CLIENTS[nextType];
    setSelectedClientIds((prev) => {
      const next = Array.from({ length: needed }, (_, i) => prev[i] ?? '');
      if (!priceTouched) {
        const autoSum = next.reduce((sum, id) => sum + (clientsById[id]?.rate ?? 0), 0);
        setPrice(autoSum > 0 ? String(autoSum) : '');
      }
      return next;
    });
    if (nextType === 'self') {
      setPrice('0');
      setIsPaid(false);
      if (!startTime) {
        setStartTime('10:00');
        setEndTime('11:00');
      }
    }
  };

  const handleClientPick = (slotIndex: number, clientId: string) => {
    setError(null);
    setSelectedClientIds((prev) => {
      const next = [...prev];
      next[slotIndex] = clientId;
      if (!priceTouched) {
        const autoSum = next.reduce((sum, id) => sum + (clientsById[id]?.rate ?? 0), 0);
        setPrice(autoSum > 0 ? String(autoSum) : '');
      }
      return next;
    });
  };

  const handleSelfStartChange = (nextStart: string) => {
    const prevDuration = Math.max(15, timeToMinutes(endTime) - timeToMinutes(startTime));
    setStartTime(nextStart);
    setEndTime(addMinutesToTime(nextStart, prevDuration));
  };

  const currentSelfDuration = Math.max(0, timeToMinutes(endTime) - timeToMinutes(startTime));
  const requiredCount = SESSION_REQUIRED_CLIENTS[sessionType];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const computedEnd = isSelf ? endTime : addMinutesToTime(startTime, 60);

    if (!startTime) {
      setError('Вкажи час початку тренування.');
      return;
    }

    if (isOutOfHours) {
      setError(`Запис клієнтів доступний з ${CLIENT_BOOKING_MIN_TIME} до ${CLIENT_BOOKING_MAX_TIME}.`);
      return;
    }

    if (!isSelf && overlappingEntry) {
      setError(
        `Час перетинається з записом ${overlappingEntry.startTime}–${overlappingEntry.endTime}. Обери інший час.`
      );
      return;
    }

    if (isSelf && timeToMinutes(computedEnd) <= timeToMinutes(startTime)) {
      setError('Час завершення має бути пізніше за час початку.');
      return;
    }

    if (requiredCount > 0) {
      if (selectedClientIds.length !== requiredCount || selectedClientIds.some((id) => !id)) {
        setError(`Обери всіх учасників (${requiredCount}) для типу «${SESSION_TYPE_LABELS[sessionType]}».`);
        return;
      }
      if (new Set(selectedClientIds).size !== selectedClientIds.length) {
        setError('Один і той самий клієнт не може бути доданий двічі в одну сесію.');
        return;
      }
    }

    const dayStatus = await db.dayCompletions.get(date);
    if (dayStatus?.isCompleted) {
      setError('Цей день уже закрито. Розблокуй день у розкладі, щоб вносити зміни.');
      return;
    }

    const payload = {
      ownerType: (isSelf ? 'self' : 'client') as 'client' | 'self',
      sessionType,
      clientIds: isSelf ? [] : selectedClientIds,
      date,
      startTime,
      endTime: computedEnd,
      price: isSelf ? 0 : Math.max(0, Number(price) || 0),
      isPaid: isSelf ? false : isPaid,
      title: isSelf ? title.trim() || 'Особисте тренування' : undefined,
    };

    if (editingEntry) {
      await db.scheduleEntries.update(editingEntry.id, payload);
    } else {
      await db.scheduleEntries.add({
        id: newId(),
        ...payload,
        status: 'planned',
        createdAt: new Date().toISOString(),
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingEntry ? 'Редагувати запис' : 'Записати тренування'}
      footer={
        <button
          type="submit"
          form="booking-form"
          disabled={!isSelf && (Boolean(overlappingEntry) || isOutOfHours || !startTime)}
          className="btn-primary w-full"
        >
          {editingEntry ? 'Зберегти зміни' : 'Записати'}
        </button>
      }
    >
      <form id="booking-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            className="rounded-xl px-3.5 py-2.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
          >
            {error}
          </div>
        )}

        {/* Session Type */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Тип тренування
          </label>
          <div className="grid grid-cols-2 gap-2">
            {SESSION_TYPES.map((type) => {
              const active = sessionType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleSelectType(type)}
                  className="min-h-11 rounded-xl border px-3 text-sm font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface-2)',
                    color: active ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: active ? 'var(--accent-strong)' : 'var(--border)',
                  }}
                >
                  {SESSION_TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Client Pickers (1 / 2 / 3) or Personal Focus */}
        {requiredCount > 0 ? (
          <div className="space-y-2.5">
            {clients.length === 0 ? (
              <p className="card-subtle p-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                Спочатку додай хоча б одного клієнта у вкладці «Клієнти».
              </p>
            ) : (
              Array.from({ length: requiredCount }, (_, idx) => {
                const chosenOther = new Set(
                  selectedClientIds.filter((id, i) => i !== idx && Boolean(id))
                );
                return (
                  <div key={idx}>
                    <label
                      className="mb-1 block text-xs font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {requiredCount === 1 ? 'Клієнт *' : `Клієнт #${idx + 1} *`}
                    </label>
                    <select
                      className="input-field"
                      value={selectedClientIds[idx] ?? ''}
                      onChange={(e) => handleClientPick(idx, e.target.value)}
                      required
                    >
                      <option value="">Обери клієнта…</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id} disabled={chosenOther.has(c.id)}>
                          {c.name}
                          {c.rate > 0 ? ` (${c.rate} ${currency})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Фокус особистого тренування
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="Наприклад, Спина + плечі або Fullbody"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              Особистий час у календарі не впливає на фінанси та статистику клієнтів.
            </p>
          </div>
        )}

        {/* Date & Time */}
        {!isSelf ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Дата
                </label>
                <input
                  type="date"
                  className="input-field num"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div>
                <label
                  className="mb-1 block text-xs font-medium"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Початок (60 хв)
                </label>
                <input
                  type="time"
                  min={CLIENT_BOOKING_MIN_TIME}
                  max={CLIENT_BOOKING_MAX_TIME}
                  className="input-field num"
                  value={startTime}
                  onChange={(e) => {
                    const next = e.target.value;
                    setStartTime(next);
                    if (next) setEndTime(addMinutesToTime(next, 60));
                  }}
                  required
                />
              </div>
            </div>

            {startTime && (
              <p
                className="num text-xs"
                style={{
                  color:
                    isOutOfHours || overlappingEntry ? 'var(--danger-text)' : 'var(--text-muted)',
                }}
              >
                {isOutOfHours
                  ? `Запис клієнтів доступний з ${CLIENT_BOOKING_MIN_TIME} до ${CLIENT_BOOKING_MAX_TIME}`
                  : overlappingEntry
                  ? `Перетин із записом ${overlappingEntry.startTime}–${overlappingEntry.endTime}`
                  : `Тривалість: ${startTime}–${computedClientEnd} (60 хв)`}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Дата
                </label>
                <input
                  type="date"
                  className="input-field"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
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
                  value={startTime}
                  onChange={(e) => handleSelfStartChange(e.target.value)}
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
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Тривалість:
              </span>
              {SELF_DURATION_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEndTime(addMinutesToTime(startTime, mins))}
                  className="min-h-9 rounded-lg border px-3 text-xs font-semibold"
                  style={{
                    backgroundColor:
                      currentSelfDuration === mins ? 'var(--accent)' : 'var(--surface-2)',
                    color: currentSelfDuration === mins ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: 'var(--border)',
                  }}
                >
                  {mins} хв
                </button>
              ))}
            </div>
          </>
        )}

        {/* Shared Price & Paid Status for Client Sessions */}
        {requiredCount > 0 && (
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {requiredCount > 1
                  ? `Спільна ціна за сесію, ${currency}`
                  : `Ціна, ${currency}`}
              </label>
              <input
                type="number"
                min="0"
                step="10"
                inputMode="decimal"
                className="input-field"
                placeholder="0"
                value={price}
                onChange={(e) => {
                  setPriceTouched(true);
                  setPrice(e.target.value);
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => setIsPaid((v) => !v)}
              className={`min-h-11 rounded-[10px] border px-3 text-sm font-medium ${
                isPaid ? 'pill-completed' : 'btn-secondary'
              }`}
            >
              {isPaid ? 'Оплачено' : 'Не оплачено'}
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
}
