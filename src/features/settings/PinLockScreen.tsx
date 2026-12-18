import { useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { hashPin } from '../../domain/backup';

interface PinLockScreenProps {
  expectedHash: string;
  onUnlocked: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function PinLockScreen({ expectedHash, onUnlocked }: PinLockScreenProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  const handleDigit = async (digit: string) => {
    if (digits.length >= 4) return;
    setError(false);
    const next = digits + digit;
    setDigits(next);

    if (next.length === 4) {
      const hashed = await hashPin(next);
      if (hashed === expectedHash) {
        onUnlocked();
      } else {
        setError(true);
        window.setTimeout(() => setDigits(''), 320);
      }
    }
  };

  const handleBackspace = () => {
    setError(false);
    setDigits((prev) => prev.slice(0, -1));
  };

  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center px-6 py-10"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      <div className="card w-full max-w-xs space-y-6 p-6 text-center">
        <div className="space-y-2">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-[12px] border"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Lock className="h-5 w-5" strokeWidth={1.5} />
          </div>
          <h1 className="text-lg font-medium">trainer.meow</h1>
          <p className="text-xs" style={{ color: error ? 'var(--danger-text)' : 'var(--text-muted)' }}>
            {error ? 'Невірний PIN-код' : 'Введи 4-значний PIN-код'}
          </p>
        </div>

        {/* 4 PIN dots */}
        <div className="flex items-center justify-center gap-3.5" aria-label="Стан введення PIN">
          {[0, 1, 2, 3].map((i) => {
            const filled = i < digits.length;
            return (
              <span
                key={i}
                className="h-3.5 w-3.5 rounded-full border transition-[background-color,border-color] duration-150"
                style={{
                  backgroundColor: filled ? 'var(--accent-strong)' : 'transparent',
                  borderColor: error
                    ? 'var(--danger-text)'
                    : filled
                    ? 'var(--accent-strong)'
                    : 'var(--border)',
                }}
              />
            );
          })}
        </div>

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {KEYS.map((key, idx) => {
            if (key === '') return <div key={idx} />;
            if (key === 'del') {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={handleBackspace}
                  aria-label="Стерти цифру"
                  className="btn-secondary h-14 px-0"
                >
                  <Delete className="h-5 w-5" strokeWidth={1.5} />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => void handleDigit(key)}
                className="btn-secondary num h-14 px-0 text-lg font-medium"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
