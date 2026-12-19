import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { db } from '../../db/database';
import {
  computeClientRevenueBreakdown,
  computeCustomRangeRevenue,
  computeFinanceSummary,
  computeSessionTypeStats,
  computeSixMonthRevenue,
  computeWeekDailyRevenue,
  formatMoney,
} from '../../domain/calculations';
import { SESSION_TYPE_LABELS } from '../../types';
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
  const typeStats = useMemo(() => computeSessionTypeStats(periodEntries), [periodEntries]);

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
          <h1 className="text-2xl font-medium leading-tight">Фінанси</h1>
          <p className="num truncate text-xs" style={{ color: 'var(--text-muted)' }}>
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
            {hideAmounts ? (
              <EyeOff className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <Eye className="h-4 w-4" strokeWidth={1.5} />
            )}
          </button>
          {period !== 'custom' && (
            <>
              <button
                type="button"
                onClick={() => shiftPeriod(-1)}
                aria-label="Попередній період"
                className="btn-secondary h-11 w-11 px-0"
              >
                <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </button>
              <button
                type="button"
                onClick={() => shiftPeriod(1)}
                aria-label="Наступний період"
                className="btn-secondary h-11 w-11 px-0"
              >
                <ChevronRight className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Period Switcher (День · Тиждень · Місяць · Період) */}
      <div className="segmented grid grid-cols-4 gap-1">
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
              className="segmented-item text-xs sm:text-sm"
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
                className="badge pill-self min-h-8 px-2.5 text-xs"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main KPI Card */}
      <div className="card space-y-4 p-5">
        <div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Отримано за період
          </p>
          <p className="num mt-1 text-3xl font-medium tracking-tight sm:text-4xl">
            {displayMoney(summary.actualIncome)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="card-subtle p-3">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Потенційно
            </p>
            <p className="num mt-1 text-base font-medium">{displayMoney(summary.potentialIncome)}</p>
          </div>
          <div className="card-subtle p-3">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Проведено тренувань
            </p>
            <p className="num mt-1 text-base font-medium">
              {summary.completedCount}
              {summary.plannedCount > 0 && (
                <span className="ml-1 text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                  +{summary.plannedCount}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Session Type Breakdown (Персональне / Спліт / Тріо / Силове) */}
      <div className="card space-y-3 p-4">
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          За типами тренувань
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          {typeStats.map((st) => (
            <div key={st.type} className="card-subtle p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">{SESSION_TYPE_LABELS[st.type]}</span>
                <span className="num text-xs" style={{ color: 'var(--text-muted)' }}>
                  {st.completedCount}
                  {st.plannedCount > 0 ? `+${st.plannedCount}` : ''}
                </span>
              </div>
              <p className="num mt-1 text-sm font-medium">{displayMoney(st.income)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Bar Chart (muted hairlines + mono labels + single accent on active bar) */}
      {chartBuckets.length > 0 && (
        <div className="card space-y-3 p-5">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {period === 'month'
              ? 'За пів року'
              : period === 'custom'
              ? 'Динаміка за обраний період'
              : 'Дохід по днях тижня'}
          </p>

          <div className="relative pt-2">
            {/* Muted horizontal gridlines */}
            <div
              className="pointer-events-none absolute inset-x-0 top-6 bottom-6 flex flex-col justify-between"
              aria-hidden="true"
            >
              <div className="border-t border-dashed" style={{ borderColor: 'var(--border)' }} />
              <div className="border-t border-dashed" style={{ borderColor: 'var(--border)' }} />
              <div className="border-t" style={{ borderColor: 'var(--border)' }} />
            </div>

            <div
              className="relative grid items-end gap-2"
              style={{
                gridTemplateColumns: `repeat(${chartBuckets.length}, minmax(0, 1fr))`,
                height: '144px',
              }}
            >
              {chartBuckets.map((b, idx) => {
                const pct =
                  b.amount > 0 ? Math.max(8, Math.round((b.amount / maxBucketAmount) * 100)) : 0;
                return (
                  <div
                    key={`${b.label}-${idx}`}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                  >
                    <span className="num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {formatCompactBucket(b.amount)}
                    </span>
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        className="w-full max-w-9 rounded-t-[6px] transition-[height,background-color] duration-200"
                        style={{
                          height: pct > 0 ? `${pct}%` : '3px',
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
                      className="num text-[11px]"
                      style={{ color: b.isCurrent ? 'var(--text)' : 'var(--text-muted)' }}
                    >
                      {b.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Client Revenue Breakdown */}
      <div className="space-y-2.5">
        <h2 className="text-base font-medium">Дохід по клієнтах</h2>
        {clientBreakdown.length === 0 ? (
          <EmptyState
            title="Немає проведених тренувань за період"
            description="Після завершення тренувань тут з'явиться розбивка доходу по клієнтах"
          />
        ) : (
          <div className="card space-y-3.5 p-4">
            {clientBreakdown.map((row) => {
              const widthPct = Math.max(6, Math.round((row.amount / maxClientAmount) * 100));
              return (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{row.label}</span>
                    <span className="num shrink-0 font-medium">{displayMoney(row.amount)}</span>
                  </div>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded"
                    style={{ backgroundColor: 'var(--surface-2)' }}
                  >
                    <div
                      className="h-full rounded"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: 'var(--accent-strong)',
                      }}
                    />
                  </div>
                  <p className="num text-[11px]" style={{ color: 'var(--text-muted)' }}>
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
