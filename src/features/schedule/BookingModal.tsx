import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newId } from '../../db/database';
import {
  CLIENT_BOOKING_MAX_TIME,
  CLIENT_BOOKING_MIN_TIME,
  findOverlappingSession,
  getDefaultSessionPrice,
  isWithinClientBookingHours,
} from '../../domain/calculations';
import { addMinutesToTime, timeToMinutes, toDateKey } from '../../domain/dates';
import {
  CLIENT_SESSION_TYPES,
  SESSION_REQUIRED_CLIENTS,
  SESSION_TYPE_LABELS,
  type AppSettings,
  type Client,
  type ClientSessionType,
  type ScheduleEntry,
  type SessionType,
} from '../../types';
import { Modal } from '../../components/ui';

interface BookingModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  initialDate?: string;
  initialStartTime?: string;
  initialClient?: Client | null;
  editingEntry?: ScheduleEntry | null;
}

const SELF_DURATION_PRESETS = [45, 60, 90];

export function BookingModal({
  open,
  onClose,
  settings,
  initialDate,
  initialStartTime,
  initialClient,
  editingEntry,
}: BookingModalProps) {
  const currency = settings.currency;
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
  const [isPaid, setIsPaid] = useState(true);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const entriesForDate = useLiveQuery(
    () => db.scheduleEntries.where('date').equals(date).toArray(),
    [date],
    []
  );

  const isSelf = sessionType === 'self';
  const isStrength = sessionType === 'strength';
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
      const padded =
        editingEntry.sessionType === 'strength'
          ? editingEntry.clientIds
          : Array.from({ length: reqCount }, (_, i) => editingEntry.clientIds[i] ?? '');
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
      const fixedPersonal = getDefaultSessionPrice('personal', settings);
      setPrice(fixedPersonal > 0 ? String(fixedPersonal) : '');
      setPriceTouched(false);
      setIsPaid(true);
      setTitle('');
    }
  }, [open, editingEntry, initialDate, initialStartTime, initialClient, settings]);

  // Keep client session endTime locked to startTime + 60 min
  useEffect(() => {
    if (!open || isSelf || !startTime) return;
    setEndTime(addMinutesToTime(startTime, 60));
  }, [open, isSelf, startTime]);

  const handleSelectType = (nextType: ClientSessionType) => {
    setSessionType(nextType);
    setError(null);
    const needed = SESSION_REQUIRED_CLIENTS[nextType];
    if (nextType === 'strength') {
      setSelectedClientIds([]);
    } else {
      setSelectedClientIds((prev) => Array.from({ length: needed }, (_, i) => prev[i] ?? ''));
    }
    if (!priceTouched) {
      const fixedPrice = getDefaultSessionPrice(nextType, settings);
      setPrice(fixedPrice > 0 ? String(fixedPrice) : '');
    }
  };

  const handleClientPick = (slotIndex: number, clientId: string) => {
    setError(null);
    setSelectedClientIds((prev) => {
      const next = [...prev];
      next[slotIndex] = clientId;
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
      setError('Вкажи час початку тренування');
      return;
    }

    if (isOutOfHours) {
      setError(`Запис доступний з ${CLIENT_BOOKING_MIN_TIME} до ${CLIENT_BOOKING_MAX_TIME}`);
      return;
    }

    if (!isSelf && overlappingEntry) {
      setError(
        `Час перетинається з записом ${overlappingEntry.startTime}–${overlappingEntry.endTime}`
      );
      return;
    }

    if (isSelf && timeToMinutes(computedEnd) <= timeToMinutes(startTime)) {
      setError('Час завершення має бути пізніше за час початку');
      return;
    }

    if (requiredCount > 0) {
      if (selectedClientIds.length !== requiredCount || selectedClientIds.some((id) => !id)) {
        setError(`Обери всіх учасників (${requiredCount}) для типу «${SESSION_TYPE_LABELS[sessionType]}»`);
        return;
      }
      if (new Set(selectedClientIds).size !== selectedClientIds.length) {
        setError('Один і той самий клієнт не може бути доданий двічі в одну сесію');
        return;
      }
    }

    const dayStatus = await db.dayCompletions.get(date);
    if (dayStatus?.isCompleted) {
      setError('Цей день уже закрито. Розблокуй день у розкладі, щоб вносити зміни');
      return;
    }

    const payload = {
      ownerType: (isSelf ? 'self' : 'client') as 'client' | 'self',
      sessionType,
      clientIds: isSelf || isStrength ? [] : selectedClientIds,
      date,
      startTime,
      endTime: computedEnd,
      price: isSelf ? 0 : Math.max(0, Number(price) || 0),
      isPaid: isSelf ? false : isPaid,
      title: isSelf
        ? title.trim() || 'Особисте тренування'
        : isStrength
        ? title.trim() || 'Силове тренування'
        : undefined,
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
            className="rounded-[10px] px-3.5 py-2.5 text-xs font-medium"
            style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger-text)' }}
          >
            {error}
          </div>
        )}

        {/* Session Type: 4 client/group types (Personal workouts live only in "Мої") */}
        {!isSelf && (
          <div>
            <label
              className="mb-1.5 block text-xs font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              Тип тренування
            </label>
            <div className="grid grid-cols-2 gap-2">
              {CLIENT_SESSION_TYPES.map((type) => {
                const active = sessionType === type;
                const typePrice = getDefaultSessionPrice(type, settings);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => handleSelectType(type)}
                    className="flex min-h-11 items-center justify-between gap-1 rounded-[10px] border px-3 text-sm font-medium transition-[background-color,border-color,color] duration-150"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--surface-2)',
                      color: active ? 'var(--accent-text)' : 'var(--text)',
                      borderColor: active ? 'var(--accent-strong)' : 'var(--border)',
                    }}
                  >
                    <span>{SESSION_TYPE_LABELS[type]}</span>
                    {typePrice > 0 && (
                      <span className="num text-xs opacity-75">{typePrice}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Client Pickers (1 / 2 / 3) OR Strength Group Title OR Self Focus */}
        {requiredCount > 0 ? (
          <div className="space-y-2.5">
            {clients.length === 0 ? (
              <p className="card-subtle p-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                Спочатку додай хоча б одного клієнта у вкладці «Клієнти»
              </p>
            ) : (
              Array.from({ length: requiredCount }, (_, idx) => {
                const chosenOther = new Set(
                  selectedClientIds.filter((id, i) => i !== idx && Boolean(id))
                );
                return (
                  <div key={idx}>
                    <label
                      className="mb-1 block text-xs font-medium"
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
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })
            )}
          </div>
        ) : isStrength ? (
          <div>
            <label
              className="mb-1.5 block text-xs font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              Назва групового тренування · необов'язково
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="Силове тренування"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        ) : (
          <div>
            <label
              className="mb-1.5 block text-xs font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              Фокус особистого тренування
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="Наприклад, Спина + плечі"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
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
                  ? `Запис доступний з ${CLIENT_BOOKING_MIN_TIME} до ${CLIENT_BOOKING_MAX_TIME}`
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
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Початок
                </label>
                <input
                  type="time"
                  className="input-field num"
                  value={startTime}
                  onChange={(e) => handleSelfStartChange(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  Кінець
                </label>
                <input
                  type="time"
                  className="input-field num"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Тривалість:
              </span>
              {SELF_DURATION_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEndTime(addMinutesToTime(startTime, mins))}
                  className="min-h-9 rounded-lg border px-3 text-xs font-medium"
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

        {/* Fixed Auto-Applied Price & Paid Status */}
        {!isSelf && (
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Ціна за тренування, {currency}
              </label>
              <input
                type="number"
                min="0"
                step="10"
                inputMode="decimal"
                className="input-field num"
                placeholder="Вкажи в Налаштуваннях"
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
