import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors"
            style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div
            className="safe-bottom border-t px-5 py-3"
            style={{ borderColor: 'var(--border)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <p className="text-base font-bold">{title}</p>
      <p className="mt-1.5 max-w-xs text-sm" style={{ color: 'var(--text-muted)' }}>
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface LineSparklineProps {
  points: { label: string; value: number }[];
  unit?: string;
}

export function LineSparkline({ points, unit = 'кг' }: LineSparklineProps) {
  if (points.length < 2) return null;

  const width = 320;
  const height = 110;
  const padX = 16;
  const padY = 18;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords = points.map((p, idx) => {
    const x = padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - ((p.value - min) / span) * (height - padY * 2);
    return { x, y, ...p };
  });

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  return (
    <div className="card-subtle p-3">
      <div className="mb-1 flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>
          Мін: <strong style={{ color: 'var(--text)' }}>{min} {unit}</strong>
        </span>
        <span>
          Макс: <strong style={{ color: 'var(--text)' }}>{max} {unit}</strong>
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-28 w-full overflow-visible">
        <path
          d={pathD}
          fill="none"
          stroke="var(--accent-strong)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c, idx) => (
          <g key={`${c.label}-${idx}`}>
            <circle cx={c.x} cy={c.y} r="4" fill="var(--surface)" stroke="var(--accent-strong)" strokeWidth="2.5" />
          </g>
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
        <span>{points[0].label}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
}
