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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-sheet flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl border sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрити"
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors duration-150"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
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
      className="flex flex-col items-center justify-center rounded-[14px] border border-dashed px-6 py-10 text-center"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1.5 max-w-xs text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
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
  const height = 112;
  const padX = 12;
  const padY = 16;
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
  const gridYs = [padY, height / 2, height - padY];

  return (
    <div className="card-subtle p-3">
      <div
        className="mb-2 flex items-center justify-between text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>
          Мін <span className="num font-medium" style={{ color: 'var(--text)' }}>{min} {unit}</span>
        </span>
        <span>
          Макс <span className="num font-medium" style={{ color: 'var(--text)' }}>{max} {unit}</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-28 w-full overflow-visible">
        {gridYs.map((gy, idx) => (
          <line
            key={idx}
            x1={padX}
            y1={gy}
            x2={width - padX}
            y2={gy}
            stroke="var(--border)"
            strokeWidth="1"
            strokeDasharray={idx === 1 ? '3 3' : undefined}
          />
        ))}
        <path
          d={pathD}
          fill="none"
          stroke="var(--accent-strong)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c, idx) => (
          <circle
            key={`${c.label}-${idx}`}
            cx={c.x}
            cy={c.y}
            r="3.5"
            fill="var(--surface)"
            stroke="var(--accent-strong)"
            strokeWidth="2"
          />
        ))}
      </svg>
      <div
        className="num mt-2 flex justify-between text-[11px]"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>{points[0].label}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  );
}
