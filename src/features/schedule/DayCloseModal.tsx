import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { db } from '../../db/database';
import { formatMoney, getClientsDisplayName, getDayProgress } from '../../domain/calculations';
import { formatNumericDate } from '../../domain/dates';
import type { Client, DayCompletion, ScheduleEntry, SessionStatus } from '../../types';
import { Modal } from '../../components/ui';

interface DayCloseModalProps {
  open: boolean;
  date: string;
  entriesForDay: ScheduleEntry[];
  clientsById: Record<string, Client>;
  currency: string;
  summaryResult: DayCompletion | null;
  onClosed: (completion: DayCompletion) => void;
  onClose: () => void;
}

export async function closeDayWithResolution(
  date: string,
  entriesForDay: ScheduleEntry[],
  resolvePendingAs?: 'completed' | 'cancelled'
): Promise<DayCompletion> {
  const progress = getDayProgress(entriesForDay);

  if (resolvePendingAs && progress.pendingPlanned.length > 0) {
    await Promise.all(
      progress.pendingPlanned.map((entry) =>
        db.scheduleEntries.update(entry.id, { status: resolvePendingAs as SessionStatus })
      )
    );
  }

  const updatedEntries = await db.scheduleEntries.where('date').equals(date).toArray();
  const finalProgress = getDayProgress(updatedEntries);

  const completion: DayCompletion = {
    date,
    isCompleted: true,
    totalSessions: finalProgress.completedCount,
    totalIncome: finalProgress.completedPaidIncome,
    completedAt: new Date().toISOString(),
  };

  await db.dayCompletions.put(completion);
  return completion;
}

export function DayCloseModal({
  open,
  date,
  entriesForDay,
  clientsById,
  currency,
  summaryResult,
  onClosed,
  onClose,
}: DayCloseModalProps) {
  const progress = getDayProgress(entriesForDay);

  const handleResolveAndClose = async (resolution?: 'completed' | 'cancelled') => {
    const result = await closeDayWithResolution(date, entriesForDay, resolution);
    onClosed(result);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={summaryResult ? 'День закрито' : `Завершити день · ${formatNumericDate(date)}`}
    >
      {summaryResult ? (
        <div className="space-y-4 text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px]"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <CheckCircle2 className="h-6 w-6" strokeWidth={1.5} />
          </div>
          <div>
            <p className="text-base font-medium">День зафіксовано</p>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              Проведено сесій:{' '}
              <span className="num font-medium" style={{ color: 'var(--text)' }}>
                {summaryResult.totalSessions}
              </span>
              {' · '}
              Дохід:{' '}
              <span className="num font-medium" style={{ color: 'var(--text)' }}>
                {formatMoney(summaryResult.totalIncome, currency)}
              </span>
            </p>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Записи за цю дату захищені від випадкового редагування. За потреби день можна розблокувати.
          </p>
          <button type="button" onClick={onClose} className="btn-primary w-full">
            Готово
          </button>
        </div>
      ) : progress.pendingPlanned.length > 0 ? (
        <div className="space-y-4">
          <div className="card-subtle flex items-start gap-3 p-3.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-bold">
                Залишилось {progress.pendingPlanned.length} невідмічених тренувань
              </p>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                Перевести їх у «Виконано» чи «Скасовано» перед закриттям дня?
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {progress.pendingPlanned.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--border)' }}
              >
                <span className="font-semibold">
                  {entry.startTime} · {getClientsDisplayName(entry.clientIds, clientsById)}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {formatMoney(entry.price, currency)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => handleResolveAndClose('completed')}
              className="btn-primary w-full"
            >
              Перевести у «Виконано» і закрити день
            </button>
            <button
              type="button"
              onClick={() => handleResolveAndClose('cancelled')}
              className="btn-secondary w-full"
            >
              Перевести у «Скасовано» і закрити день
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Усі тренування за день відмічені ({progress.completedCount} проведено). Оплачений дохід:{' '}
            <strong style={{ color: 'var(--text)' }}>
              {formatMoney(progress.completedPaidIncome, currency)}
            </strong>
            .
          </p>
          <button
            type="button"
            onClick={() => handleResolveAndClose()}
            className="btn-primary w-full"
          >
            Підтвердити та закрити день
          </button>
        </div>
      )}
    </Modal>
  );
}
