import type { ReactNode } from 'react';
import { Calendar, Contrast, Dumbbell, Settings, Users, Wallet } from 'lucide-react';
import type { MainTab, ThemeMode } from '../types';
import type { CloudSyncState } from '../sync/cloudSync';

interface LayoutProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenCloudStatus: () => void;
  saveStatus: 'saved' | 'saving';
  cloudState: CloudSyncState;
  children: ReactNode;
}

const NAV_ITEMS: { id: MainTab; label: string; icon: typeof Calendar }[] = [
  { id: 'schedule', label: 'Розклад', icon: Calendar },
  { id: 'clients', label: 'Клієнти', icon: Users },
  { id: 'finances', label: 'Фінанси', icon: Wallet },
  { id: 'my', label: 'Мої', icon: Dumbbell },
];

/** Flat geometric cat-ears mark in solid text ink (replaces emoji) */
function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 10L7 4l4 4h2l4-4 2 6v4a7 7 0 0 1-14 0v-4Z" />
      <circle cx="9.5" cy="13" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="13" r="0.8" fill="currentColor" stroke="none" />
      <path d="M10.5 16l1.5 1 1.5-1" />
    </svg>
  );
}

export function Layout({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenCloudStatus,
  saveStatus,
  cloudState,
  children,
}: LayoutProps) {
  const statusLabel =
    saveStatus === 'saving'
      ? 'Збереження'
      : cloudState === 'syncing'
      ? 'Синхронізація'
      : cloudState === 'synced'
      ? 'Хмара ок'
      : cloudState === 'offline'
      ? 'Офлайн'
      : cloudState === 'conflict'
      ? 'Конфлікт'
      : cloudState === 'error'
      ? 'Помилка'
      : 'Збережено';

  const statusDotColor =
    cloudState === 'conflict' || cloudState === 'error'
      ? 'var(--danger-text)'
      : saveStatus === 'saving' || cloudState === 'syncing' || cloudState === 'offline'
      ? 'var(--text-muted)'
      : 'var(--accent-strong)';
  return (
    <div
      className="flex min-h-dvh flex-col"
      style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}
    >
      {/* Top Sticky Header (56px / 4px grid) */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg border"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <BrandMark />
            </span>
            <span className="text-base font-semibold">trainer.meow</span>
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
                  className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-[background-color,color] duration-150"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--accent-text)' : 'var(--text-muted)',
                  }}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.5} />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right Controls: Live saved/sync signature dot, ЧБ toggle, Settings */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCloudStatus}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs transition-colors duration-150"
              style={{
                color:
                  cloudState === 'conflict' || cloudState === 'error'
                    ? 'var(--danger-text)'
                    : 'var(--text-muted)',
              }}
              title="Стан збереження та хмарної синхронізації"
            >
              <span
                className="h-2 w-2 rounded-full transition-colors duration-150"
                style={{ backgroundColor: statusDotColor }}
              />
              <span className="num hidden sm:inline">{statusLabel}</span>
              {(cloudState === 'conflict' || cloudState === 'offline') && (
                <span className="num sm:hidden">{statusLabel}</span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Перемкнути тему Пастельна або ЧБ"
              title={theme === 'bw' ? 'Увімкнути пастельну тему' : 'Увімкнути режим ЧБ'}
              className="flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-[background-color,color,border-color] duration-150"
              style={{
                backgroundColor: theme === 'bw' ? 'var(--accent)' : 'var(--surface-2)',
                color: theme === 'bw' ? 'var(--accent-text)' : 'var(--text)',
                borderColor: 'var(--border)',
              }}
            >
              <Contrast className="h-4 w-4" strokeWidth={1.5} />
              <span>ЧБ</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Налаштування"
              className="flex h-9 w-9 items-center justify-center rounded-lg border transition-[background-color,border-color] duration-150"
              style={{
                backgroundColor: 'var(--surface-2)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <Settings className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-24 lg:px-6 lg:pb-8">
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
                className="relative flex h-14 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-150"
                style={{
                  color: active ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {active && (
                  <span
                    className="absolute top-0 h-0.5 w-8 rounded-b"
                    style={{ backgroundColor: 'var(--accent-strong)' }}
                  />
                )}
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
