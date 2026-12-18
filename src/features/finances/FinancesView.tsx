import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  computeClientRevenueBreakdown,
  computeFinanceSummary,
  computeSixMonthRevenue,
  computeWeekDailyRevenue,
  formatMoney,
  getClientsDisplayName,
} from '../../domain/calculations';
import {
  addDays,
  formatMonthYearUk,
  formatNumericDate,
  getMonthPrefix,
  getWeekDates,
  parseDateKey,
  toDateKey,
} from '../../domain/dates';
import { SESSION_TYPE_LABELS } from '../../types';
import { EmptyState } from '../../components/ui';

interface FinancesViewProps {
  currency: string;
}

type PeriodMode = 'day' | 'week' | 'month';

export function FinancesView({ currency }: FinancesViewProps) {
  const today = toDateKey();
  const [period, setPeriod] = useState<PeriodMode>('month');
  const [anchorDate, setAnchorDate] = useState(today);
  const [hideAmounts, setHideAmounts] = useState(false);
  const [listTab, setListTab] = useState<'clients' | 'debtors'>('clients');
  const [allTimeDebts, setAllTimeDebts] = useState(true);

  const allEntries = useLiveQuery(
    () => db.scheduleEntries.where('ownerType').equals('client').toArray(),
    [],
    []
  );
  const clients = useLiveQuery(() => db.clients.toArray(), [], []);
  const clientsById = useMemo(
    () => Object.fromEntries(clients.map((c) => [c.id, c])),
    [clients]
  );

  const anchorObj = useMemo(() => parseDateKey(anchorDate), [anchorDate]);
  const anchorYear = anchorObj.getFullYear();
  const anchorMonth0 = anchorObj.getMonth();
  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);

  const periodEntries = useMemo(() => {
    if (period === 'day') {
      return allEntries.filter((e) => e.date === anchorDate);
    }
    if (period === 'week') {
      const start = weekDates[0];
      const end = weekDates[6];
      return allEntries.filter((e) => e.date >= start && e.date <= end);
    }
    const prefix = getMonthPrefix(anchorYear, anchorMonth0);
    return allEntries.filter((e) => e.date.startsWith(prefix));
  }, [allEntries, period, anchorDate, weekDates, anchorYear, anchorMonth0]);

  const summary = useMemo(() => computeFinanceSummary(periodEntries), [periodEntries]);
  const allTimeSummary = useMemo(() => computeFinanceSummary(allEntries), [allEntries]);

  const chartBuckets = useMemo(() => {
    if (period === 'month') {
      return computeSixMonthRevenue(allEntries, anchorYear, anchorMonth0);
    }
    return computeWeekDailyRevenue(allEntries, anchorDate);
  }, [allEntries, period, anchorYear, anchorMonth0, anchorDate]);

  const maxBucketAmount = useMemo(
    () => Math.max(1, ...chartBuckets.map((b) => b.amount)),
    [chartBuckets]
  );

  const clientBreakdown = useMemo(
    () => computeClientRevenueBreakdown(periodEntries, clientsById),
    [periodEntries, clientsById]
  );
  const maxClientAmount = clientBreakdown[0]?.amount || 1;

  const displayedDebtors = useMemo(() => {
    const src = allTimeDebts ? allTimeSummary.unpaidCompleted : summary.unpaidCompleted;
    return [...src].sort((a, b) =>
      a.date !== b.date ? b.date.localeCompare(a.date) : b.startTime.localeCompare(a.startTime)
    );
  }, [allTimeDebts, allTimeSummary.unpaidCompleted, summary.unpaidCompleted]);

  const shiftPeriod = (dir: -1 | 1) => {
    if (period === 'day') {
      setAnchorDate((d) => addDays(d, dir));
    } else if (period === 'week') {
      setAnchorDate((d) => addDays(d, dir * 7));
    } else {
      const next = new Date(anchorYear, anchorMonth0 + dir, 1);
      setAnchorDate(toDateKey(next));
    }
  };

  const periodSubtitle = useMemo(() => {
    if (period === 'day') return formatNumericDate(anchorDate);
    if (period === 'week') {
      return `${formatNumericDate(weekDates[0])} — ${formatNumericDate(weekDates[6])}`;
    }
    return formatMonthYearUk(anchorYear, anchorMonth0);
  }, [period, anchorDate, weekDates, anchorYear, anchorMonth0]);

  const displayMoney = (val: number) => (hideAmounts ? '••••' : formatMoney(val, currency));

  const formatCompactBucket = (amount: number): string => {
    if (hideAmounts) return '•';
    if (amount === 0) return '0';
    if (amount >= 1000) {
      const k = Math.round((amount / 1000) * 10) / 10;
      return `${String(k).replace('.', ',')}к`;
    }
    return String(Math.round(amount));
  };

  const markPaid = async (entryId: string) => {
    await db.scheduleEntries.update(entryId, { isPaid: true });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold leading-tight tracking-tight">Фінанси</h1>
          <p className="truncate text-sm" style={{ color: 'var(--text-muted)' }}>
            {periodSubtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHideAmounts((v) => !v)}
            aria-label={hideAmounts ? 'Показати суми' : 'Приховати суми'}
            className="btn-secondary h-11 w-11 px-0"
          >
            {hideAmounts ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Попередній період"
            className="btn-secondary h-11 w-11 px-0"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Наступний період"
            className="btn-secondary h-11 w-11 px-0"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Period Switcher */}
      <div
        className="grid grid-cols-3 gap-1 rounded-2xl border p-1"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {(
          [
            ['day', 'День'],
            ['week', 'Тиждень'],
            ['month', 'Місяць'],
          ] as const
        ).map(([id, label]) => {
          const active = period === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className="min-h-10 rounded-xl text-sm font-semibold transition-colors"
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

      {/* Main KPI Card */}
      <div className="card space-y-4 p-4">
        <div>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Отримано (фактичний дохід)
          </p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight">
            {displayMoney(summary.actualIncome)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="card-subtle p-2.5">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Потенційно
            </p>
            <p className="mt-0.5 text-sm font-extrabold">{displayMoney(summary.potentialIncome)}</p>
          </div>
          <div className="card-subtle p-2.5">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Борг
            </p>
            <p className="mt-0.5 text-sm font-extrabold">{displayMoney(summary.debtIncome)}</p>
          </div>
          <div className="card-subtle p-2.5">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Сер. чек · Сесій
            </p>
            <p className="mt-0.5 text-sm font-extrabold">
              {hideAmounts ? '••' : summary.averageCheck} · {summary.completedCount}
            </p>
          </div>
        </div>
      </div>

      {/* Bar Chart */}
      <div className="card space-y-3 p-4">
        <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          {period === 'month' ? 'За пів року' : 'Дохід по днях тижня'}
        </p>

        <div
          className="grid items-end gap-2 pt-2"
          style={{
            gridTemplateColumns: `repeat(${chartBuckets.length}, minmax(0, 1fr))`,
            height: '132px',
          }}
        >
          {chartBuckets.map((b, idx) => {
            const pct = b.amount > 0 ? Math.max(10, Math.round((b.amount / maxBucketAmount) * 100)) : 0;
            return (
              <div key={`${b.label}-${idx}`} className="flex h-full flex-col items-center justify-end gap-1.5">
                <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatCompactBucket(b.amount)}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    className="w-full max-w-10 rounded-t-lg transition-all"
                    style={{
                      height: pct > 0 ? `${pct}%` : '4px',
                      backgroundColor:
                        b.amount === 0
                          ? 'var(--border)'
                          : b.isCurrent
                          ? 'var(--accent-strong)'
                          : 'var(--accent)',
                    }}
                  />
                </div>
                <span
                  className="text-[11px] font-semibold"
                  style={{ color: b.isCurrent ? 'var(--text)' : 'var(--text-muted)' }}
                >
                  {b.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clients vs Debtors Tabs */}
      <div
        className="grid grid-cols-2 gap-1 rounded-2xl border p-1"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => setListTab('clients')}
          className="min-h-10 rounded-xl text-sm font-semibold"
          style={{
            backgroundColor: listTab === 'clients' ? 'var(--accent)' : 'transparent',
            color: listTab === 'clients' ? 'var(--accent-text)' : 'var(--text-muted)',
          }}
        >
          Хто скільки приніс
        </button>
        <button
          type="button"
          onClick={() => setListTab('debtors')}
          className="min-h-10 rounded-xl text-sm font-semibold"
          style={{
            backgroundColor: listTab === 'debtors' ? 'var(--accent)' : 'transparent',
            color: listTab === 'debtors' ? 'var(--accent-text)' : 'var(--text-muted)',
          }}
        >
          Боржники ({allTimeSummary.unpaidCompleted.length})
        </button>
      </div>

      {/* Tab: Client Revenue Ranking */}
      {listTab === 'clients' && (
        <div className="space-y-2.5">
          {clientBreakdown.length === 0 ? (
            <EmptyState
              title="Немає оплачених сесій за період"
              description="Коли проведені тренування будуть позначені як «Оплачено», тут з'явиться розбивка по клієнтах."
            />
          ) : (
            <div className="card space-y-3 p-4">
              {clientBreakdown.map((row) => {
                const widthPct = Math.max(8, Math.round((row.amount / maxClientAmount) * 100));
                return (
                  <div key={row.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-bold">{row.label}</span>
                      <span className="shrink-0 font-extrabold">
                        {displayMoney(row.amount)}
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--surface-2)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: 'var(--accent-strong)',
                        }}
                      />
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Оплачених сесій: {row.sessionsCount}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Debtors */}
      {listTab === 'debtors' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Проведені, але неоплачені тренування
            </span>
            <button
              type="button"
              onClick={() => setAllTimeDebts((v) => !v)}
              className="text-xs font-bold underline"
            >
              {allTimeDebts ? 'Лише за період' : 'Показати за весь час'}
            </button>
          </div>

          {displayedDebtors.length === 0 ? (
            <EmptyState
              title="Боргів немає"
              description="Усі проведені тренування оплачені."
            />
          ) : (
            <div className="space-y-2">
              {displayedDebtors.map((entry) => (
                <div
                  key={entry.id}
                  className="card flex items-center justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {getClientsDisplayName(entry.clientIds, clientsById)}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {formatNumericDate(entry.date)} · {entry.startTime} ·{' '}
                      {SESSION_TYPE_LABELS[entry.sessionType]} ·{' '}
                      <strong style={{ color: 'var(--text)' }}>
                        {displayMoney(entry.price)}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => markPaid(entry.id)}
                    className="btn-primary shrink-0 px-3 text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Оплачено
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
