import type { ReactNode } from 'react';
import { Calendar, Contrast, Dumbbell, Settings, Users, Wallet } from 'lucide-react';
import type { MainTab, ThemeMode } from '../types';

interface LayoutProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  saveStatus: 'saved' | 'saving';
  children: ReactNode;
}

const NAV_ITEMS: { id: MainTab; label: string; icon: typeof Calendar }[] = [
  { id: 'schedule', label: 'Розклад', icon: Calendar },
  { id: 'clients', label: 'Клієнти', icon: Users },
  { id: 'finances', label: 'Фінанси', icon: Wallet },
  { id: 'my', label: 'Мої', icon: Dumbbell },
];

export function Layout({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  onOpenSettings,
  saveStatus,
  children,
}: LayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      {/* Top Sticky Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 90%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-base font-extrabold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
              aria-hidden="true"
            >
              🐾
            </span>
            <span className="text-base font-extrabold tracking-tight">trainer.meow</span>
          </div>

          {/* Desktop Horizontal Nav */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Головна навігація">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-muted)',
                  }}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Saved status, ЧБ button, Settings */}
          <div className="flex items-center gap-2">
            <span
              className="hidden items-center gap-1.5 text-xs font-medium sm:inline-flex"
              style={{ color: 'var(--text-muted)' }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    saveStatus === 'saving' ? 'var(--text-muted)' : 'var(--accent-strong)',
                }}
              />
              {saveStatus === 'saving' ? 'Збереження…' : 'Збережено'}
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Перемкнути тему Пастельна або ЧБ"
              title={theme === 'bw' ? 'Увімкнути пастельну тему' : 'Увімкнути режим ЧБ'}
              className="flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold tracking-wide transition-colors"
              style={{
                backgroundColor: theme === 'bw' ? 'var(--accent)' : 'var(--surface-2)',
                color: theme === 'bw' ? 'var(--accent-text)' : 'var(--text)',
                borderColor: 'var(--border)',
              }}
            >
              <Contrast className="h-4 w-4" />
              <span>ЧБ</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Налаштування"
              className="flex h-11 w-11 items-center justify-center rounded-xl border transition-colors"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-24 lg:pb-8">
        {children}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t lg:hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
        }}
        aria-label="Мобільна навігація"
      >
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className="relative flex min-h-14 flex-col items-center justify-center gap-1 pt-2 pb-1 text-[11px] font-semibold"
                style={{
                  color: active ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {active && (
                  <span
                    className="absolute top-0 h-1 w-8 rounded-b-full"
                    style={{ backgroundColor: 'var(--accent-strong)' }}
                  />
                )}
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
