import { CheckCircle2, Circle, Dumbbell, Edit3, Lock, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import { formatMoney, getClientsDisplayName } from '../../domain/calculations';
import { formatNumericDate } from '../../domain/dates';
import {
  SESSION_STATUS_LABELS,
  SESSION_TYPE_LABELS,
  type Client,
  type ScheduleEntry,
  type SessionStatus,
} from '../../types';
import { Modal } from '../../components/ui';

interface SessionActionModalProps {
  entry: ScheduleEntry | null;
  clientsById: Record<string, Client>;
  currency: string;
  isDayLocked: boolean;
  onClose: () => void;
  onEdit: (entry: ScheduleEntry) => void;
  onOpenWorkout: (entry: ScheduleEntry) => void;
}

const STATUSES: SessionStatus[] = ['planned', 'completed', 'cancelled', 'rescheduled'];

export function SessionActionModal({
  entry,
  clientsById,
  currency,
  isDayLocked,
  onClose,
  onEdit,
  onOpenWorkout,
}: SessionActionModalProps) {
  if (!entry) return null;

  const isClientSession = entry.ownerType === 'client';
  const title = isClientSession
    ? getClientsDisplayName(entry.clientIds, clientsById)
    : entry.title || 'Особисте тренування';

  const setStatus = async (status: SessionStatus) => {
    if (isDayLocked) return;
    await db.scheduleEntries.update(entry.id, { status });
  };

  const togglePaid = async () => {
    if (isDayLocked || !isClientSession) return;
    await db.scheduleEntries.update(entry.id, { isPaid: !entry.isPaid });
  };

  const handleDelete = async () => {
    if (isDayLocked) return;
    await db.scheduleEntries.delete(entry.id);
    onClose();
  };

  return (
    <Modal open={Boolean(entry)} onClose={onClose} title={title}>
      <div className="space-y-4">
        <div className="card-subtle flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          <div>
            <p className="font-bold">
              {formatNumericDate(entry.date)} · {entry.startTime}–{entry.endTime}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {SESSION_TYPE_LABELS[entry.sessionType]}
              {isClientSession ? ` · ${formatMoney(entry.price, currency)}` : ' · без впливу на фінанси'}
            </p>
          </div>
          {isClientSession && (
            <button
              type="button"
              disabled={isDayLocked}
              onClick={togglePaid}
              className={`flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
                entry.isPaid ? 'pill-completed' : 'pill-planned'
              }`}
            >
              {entry.isPaid ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Оплачено
                </>
              ) : (
                <>
                  <Circle className="h-4 w-4" /> Не оплачено
                </>
              )}
            </button>
          )}
        </div>

        {isDayLocked && (
          <div
            className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <Lock className="h-4 w-4 shrink-0" />
            День закрито — розблокуй день у розкладі, щоб змінити статус чи оплату.
          </div>
        )}

        {/* Open Workout Logger */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenWorkout(entry);
          }}
          className="btn-primary w-full"
        >
          <Dumbbell className="h-5 w-5" />
          Відкрити щоденник тренування
        </button>

        {/* Status Grid */}
        <div>
          <p className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Статус сесії
          </p>
          <div className="grid grid-cols-2 gap-2">
            {STATUSES.map((st) => {
              const active = entry.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={isDayLocked}
                  onClick={() => setStatus(st)}
                  className="min-h-11 rounded-xl border px-3 text-sm font-semibold disabled:opacity-45"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--surface-2)',
                    color: active ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: active ? 'var(--accent-strong)' : 'var(--border)',
                  }}
                >
                  {SESSION_STATUS_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Edit / Delete */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={isDayLocked}
            onClick={() => {
              onClose();
              onEdit(entry);
            }}
            className="btn-secondary disabled:opacity-45"
          >
            <Edit3 className="h-4 w-4" />
            Змінити час
          </button>
          <button
            type="button"
            disabled={isDayLocked}
            onClick={handleDelete}
            className="btn-secondary disabled:opacity-45"
            style={{ color: 'var(--danger-text)' }}
          >
            <Trash2 className="h-4 w-4" />
            Видалити
          </button>
        </div>
      </div>
    </Modal>
  );
}
