import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { db } from '../../db/database';
import {
  computeClientRevenueBreakdown,
  computeCustomRangeRevenue,
  computeFinanceSummary,
  computeSixMonthRevenue,
  computeWeekDailyRevenue,
  formatMoney,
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
import { EmptyState } from '../../components/ui';

interface FinancesViewProps {
  currency: string;
}

type PeriodMode = 'day' | 'week' | 'month' | 'custom';

export function FinancesView({ currency }: FinancesViewProps) {
  const today = toDateKey();
  const todayObj = parseDateKey(today);
  const defaultMonthStart = `${getMonthPrefix(todayObj.getFullYear(), todayObj.getMonth())}-01`;

  const [period, setPeriod] = useState<PeriodMode>('month');
  const [anchorDate, setAnchorDate] = useState(today);
  const [customStart, setCustomStart] = useState(defaultMonthStart);
  const [customEnd, setCustomEnd] = useState(today);
  const [hideAmounts, setHideAmounts] = useState(false);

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

  const normalizedCustom = useMemo(() => {
    return customStart <= customEnd
      ? { start: customStart, end: customEnd }
      : { start: customEnd, end: customStart };
  }, [customStart, customEnd]);

  const periodEntries = useMemo(() => {
    if (period === 'day') {
      return allEntries.filter((e) => e.date === anchorDate);
    }
    if (period === 'week') {
      const start = weekDates[0];
      const end = weekDates[6];
      return allEntries.filter((e) => e.date >= start && e.date <= end);
    }
    if (period === 'custom') {
      return allEntries.filter(
        (e) => e.date >= normalizedCustom.start && e.date <= normalizedCustom.end
      );
    }
    const prefix = getMonthPrefix(anchorYear, anchorMonth0);
    return allEntries.filter((e) => e.date.startsWith(prefix));
  }, [allEntries, period, anchorDate, weekDates, normalizedCustom, anchorYear, anchorMonth0]);

  const summary = useMemo(() => computeFinanceSummary(periodEntries), [periodEntries]);

  const chartBuckets = useMemo(() => {
    if (period === 'month') {
      return computeSixMonthRevenue(allEntries, anchorYear, anchorMonth0);
    }
    if (period === 'custom') {
      return computeCustomRangeRevenue(
        allEntries,
        normalizedCustom.start,
        normalizedCustom.end
      );
    }
    return computeWeekDailyRevenue(allEntries, anchorDate);
  }, [allEntries, period, anchorYear, anchorMonth0, normalizedCustom, anchorDate]);

  const maxBucketAmount = useMemo(
    () => Math.max(1, ...chartBuckets.map((b) => b.amount)),
    [chartBuckets]
  );

  const clientBreakdown = useMemo(
    () => computeClientRevenueBreakdown(periodEntries, clientsById),
    [periodEntries, clientsById]
  );
  const maxClientAmount = clientBreakdown[0]?.amount || 1;

  const shiftPeriod = (dir: -1 | 1) => {
    if (period === 'day') {
      setAnchorDate((d) => addDays(d, dir));
    } else if (period === 'week') {
      setAnchorDate((d) => addDays(d, dir * 7));
    } else if (period === 'month') {
      const next = new Date(anchorYear, anchorMonth0 + dir, 1);
      setAnchorDate(toDateKey(next));
    }
  };

  const applyCustomPreset = (preset: '7d' | 'thisMonth' | 'prevMonth' | '3m') => {
    const now = parseDateKey(today);
    if (preset === '7d') {
      setCustomStart(addDays(today, -6));
      setCustomEnd(today);
    } else if (preset === 'thisMonth') {
      setCustomStart(`${getMonthPrefix(now.getFullYear(), now.getMonth())}-01`);
      setCustomEnd(today);
    } else if (preset === 'prevMonth') {
      const firstPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastPrev = new Date(now.getFullYear(), now.getMonth(), 0);
      setCustomStart(toDateKey(firstPrev));
      setCustomEnd(toDateKey(lastPrev));
    } else {
      const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      setCustomStart(toDateKey(threeMonthsAgo));
      setCustomEnd(today);
    }
  };

  const periodSubtitle = useMemo(() => {
    if (period === 'day') return formatNumericDate(anchorDate);
    if (period === 'week') {
      return `${formatNumericDate(weekDates[0])} — ${formatNumericDate(weekDates[6])}`;
    }
    if (period === 'custom') {
      return `${formatNumericDate(normalizedCustom.start)} — ${formatNumericDate(
        normalizedCustom.end
      )}`;
    }
    return formatMonthYearUk(anchorYear, anchorMonth0);
  }, [period, anchorDate, weekDates, normalizedCustom, anchorYear, anchorMonth0]);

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
          {period !== 'custom' && (
            <>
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
            </>
          )}
        </div>
      </div>

      {/* Period Switcher (День · Тиждень · Місяць · Період) */}
      <div
        className="grid grid-cols-4 gap-1 rounded-2xl border p-1"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {(
          [
            ['day', 'День'],
            ['week', 'Тиждень'],
            ['month', 'Місяць'],
            ['custom', 'Період'],
          ] as const
        ).map(([id, label]) => {
          const active = period === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className="min-h-10 rounded-xl text-xs font-semibold transition-colors sm:text-sm"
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

      {/* Monobank-style Custom Range Picker */}
      {period === 'custom' && (
        <div className="card space-y-3 p-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Від
              </label>
              <input
                type="date"
                className="input-field min-h-10 text-sm"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                До
              </label>
              <input
                type="date"
                className="input-field min-h-10 text-sm"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['7d', '7 днів'],
                ['thisMonth', 'Цей місяць'],
                ['prevMonth', 'Минулий місяць'],
                ['3m', '3 місяці'],
              ] as const
            ).map(([presetId, label]) => (
              <button
                key={presetId}
                type="button"
                onClick={() => applyCustomPreset(presetId)}
                className="pill-self min-h-8 rounded-full px-3 text-xs font-semibold"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main KPI Card */}
      <div className="card space-y-4 p-4">
        <div>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Отримано за період
          </p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight">
            {displayMoney(summary.actualIncome)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="card-subtle p-3">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Потенційно (із запланованими)
            </p>
            <p className="mt-0.5 text-base font-extrabold">{displayMoney(summary.potentialIncome)}</p>
          </div>
          <div className="card-subtle p-3">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Проведено тренувань
            </p>
            <p className="mt-0.5 text-base font-extrabold">
              {summary.completedCount}
              {summary.plannedCount > 0 && (
                <span className="ml-1 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  (+{summary.plannedCount} заплан.)
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Bar Chart */}
      {chartBuckets.length > 0 && (
        <div className="card space-y-3 p-4">
          <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {period === 'month'
              ? 'За пів року'
              : period === 'custom'
              ? 'Динаміка за обраний період'
              : 'Дохід по днях тижня'}
          </p>

          <div
            className="grid items-end gap-1.5 pt-2"
            style={{
              gridTemplateColumns: `repeat(${chartBuckets.length}, minmax(0, 1fr))`,
              height: '132px',
            }}
          >
            {chartBuckets.map((b, idx) => {
              const pct =
                b.amount > 0 ? Math.max(10, Math.round((b.amount / maxBucketAmount) * 100)) : 0;
              return (
                <div
                  key={`${b.label}-${idx}`}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span
                    className="text-[10px] font-bold tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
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
                    className="text-[10px] font-semibold"
                    style={{ color: b.isCurrent ? 'var(--text)' : 'var(--text-muted)' }}
                  >
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Client Revenue Breakdown */}
      <div className="space-y-2.5">
        <h2 className="text-base font-extrabold">Дохід по клієнтах</h2>
        {clientBreakdown.length === 0 ? (
          <EmptyState
            title="Немає проведених тренувань за період"
            description="Після завершення тренувань тут з'явиться розбивка доходу по клієнтах."
          />
        ) : (
          <div className="card space-y-3 p-4">
            {clientBreakdown.map((row) => {
              const widthPct = Math.max(8, Math.round((row.amount / maxClientAmount) * 100));
              return (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-bold">{row.label}</span>
                    <span className="shrink-0 font-extrabold">{displayMoney(row.amount)}</span>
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
                    Тренувань: {row.sessionsCount}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
