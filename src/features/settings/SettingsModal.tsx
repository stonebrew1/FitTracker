import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  ShieldOff,
  Upload,
} from 'lucide-react';
import { db } from '../../db/database';
import {
  buildSessionsCsv,
  downloadTextFile,
  exportBackupPayload,
  hashPin,
  importBackupPayload,
} from '../../domain/backup';
import { toDateKey } from '../../domain/dates';
import type { AppSettings, ThemeMode } from '../../types';
import { Modal } from '../../components/ui';
import { ExerciseCatalogContent } from '../exercises/ExerciseCatalogModal';

export type SettingsTab = 'exercises' | 'general' | 'backup';

interface SettingsModalProps {
  open: boolean;
  initialTab: SettingsTab;
  settings: AppSettings;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onLockNow: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  initialTab,
  settings,
  theme,
  onSetTheme,
  onLockNow,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [currency, setCurrency] = useState(settings.currency);
  const [workStart, setWorkStart] = useState(settings.workStart);
  const [workEnd, setWorkEnd] = useState(settings.workEnd);
  const [slotStep, setSlotStep] = useState<30 | 60>(settings.slotStepMinutes);

  // PIN setup state
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinMessage, setPinMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Backup state
  const [backupMessage, setBackupMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setCurrency(settings.currency);
    setWorkStart(settings.workStart);
    setWorkEnd(settings.workEnd);
    setSlotStep(settings.slotStepMinutes);
    setPinDraft('');
    setPinConfirm('');
    setPinMessage(null);
    setBackupMessage(null);
  }, [open, initialTab, settings]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeEnd = workEnd > '19:00' ? '19:00' : workEnd;
    await db.settings.put({
      ...settings,
      id: 'default',
      currency: currency.trim() || 'грн',
      workStart,
      workEnd: safeEnd,
      slotStepMinutes: slotStep,
    });
    setPinMessage({ type: 'ok', text: 'Налаштування збережено' });
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    if (!/^\d{4}$/.test(pinDraft)) {
      setPinMessage({ type: 'err', text: 'PIN має складатися рівно з 4 цифр' });
      return;
    }
    if (pinDraft !== pinConfirm) {
      setPinMessage({ type: 'err', text: 'Введені PIN-коди не збігаються' });
      return;
    }
    const pinHash = await hashPin(pinDraft);
    await db.settings.put({
      ...settings,
      id: 'default',
      pinEnabled: true,
      pinHash,
    });
    setPinDraft('');
    setPinConfirm('');
    setPinMessage({ type: 'ok', text: 'PIN-код увімкнено' });
  };

  const handleDisablePin = async () => {
    await db.settings.put({
      ...settings,
      id: 'default',
      pinEnabled: false,
      pinHash: undefined,
    });
    setPinMessage({ type: 'ok', text: 'PIN-код вимкнено' });
  };

  const handleExportJson = async () => {
    const payload = await exportBackupPayload();
    const filename = `trainer-meow-backup-${toDateKey()}.json`;
    downloadTextFile(filename, JSON.stringify(payload, null, 2), 'application/json');
    setBackupMessage({ type: 'ok', text: `Завантажено ${filename}` });
  };

  const handleExportCsv = async () => {
    const [entries, clients] = await Promise.all([
      db.scheduleEntries.toArray(),
      db.clients.toArray(),
    ]);
    const clientsById = Object.fromEntries(clients.map((c) => [c.id, c]));
    const csv = buildSessionsCsv(entries, clientsById);
    const filename = `trainer-meow-sessions-${toDateKey()}.csv`;
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
    setBackupMessage({ type: 'ok', text: `Завантажено ${filename}` });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await importBackupPayload(parsed);
      setBackupMessage({ type: 'ok', text: 'Резервну копію успішно відновлено' });
    } catch (err) {
      setBackupMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Не вдалося прочитати файл JSON',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Налаштування">
      <div className="space-y-4">
        {/* Segmented tabs */}
        <div className="segmented grid grid-cols-3 gap-1">
          {(
            [
              ['exercises', 'Вправи'],
              ['general', 'Загальні'],
              ['backup', 'Бекап'],
            ] as const
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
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

        {/* Tab 1: Exercise Catalog */}
        {tab === 'exercises' && <ExerciseCatalogContent />}

        {/* Tab 2: General & PIN */}
        {tab === 'general' && (
          <div className="space-y-4">
            {pinMessage && (
              <div
                className="rounded-[10px] px-3.5 py-2.5 text-xs font-medium"
                style={{
                  backgroundColor:
                    pinMessage.type === 'ok' ? 'var(--accent)' : 'var(--danger-bg)',
                  color:
                    pinMessage.type === 'ok' ? 'var(--accent-text)' : 'var(--danger-text)',
                }}
              >
                {pinMessage.text}
              </div>
            )}

            {/* Theme switcher */}
            <div className="card-subtle space-y-2 p-3.5">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Кольорова тема
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['pastel', 'Пастельна'],
                    ['bw', 'ЧБ (монохром)'],
                  ] as const
                ).map(([t, label]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onSetTheme(t)}
                    className="min-h-10 rounded-[10px] border text-sm font-medium"
                    style={{
                      backgroundColor: theme === t ? 'var(--accent)' : 'var(--surface)',
                      color: theme === t ? 'var(--accent-text)' : 'var(--text)',
                      borderColor: theme === t ? 'var(--accent-strong)' : 'var(--border)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Schedule & Currency settings */}
            <form onSubmit={handleSaveGeneral} className="card-subtle space-y-3 p-3.5">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Розклад та валюта
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                    Початок сітки
                  </label>
                  <select
                    className="input-field num min-h-10 text-sm"
                    value={workStart}
                    onChange={(e) => setWorkStart(e.target.value)}
                  >
                    {['07:00', '08:00', '09:00', '10:00'].map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                    Кінець сітки
                  </label>
                  <select
                    className="input-field num min-h-10 text-sm"
                    value={workEnd}
                    onChange={(e) => setWorkEnd(e.target.value)}
                  >
                    {['16:00', '17:00', '18:00', '19:00'].map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                    Валюта
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    className="input-field min-h-10 text-sm"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                    Крок сітки
                  </label>
                  <select
                    className="input-field num min-h-10 text-sm"
                    value={slotStep}
                    onChange={(e) => setSlotStep(Number(e.target.value) as 30 | 60)}
                  >
                    <option value={60}>60 хв</option>
                    <option value={30}>30 хв</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="btn-primary w-full text-sm">
                Зберегти налаштування
              </button>
            </form>

            {/* Optional 4-digit PIN Lock */}
            <div className="card-subtle space-y-3 p-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                  <span className="text-sm font-medium">Захист PIN-кодом</span>
                </div>
                <span className={`badge ${settings.pinEnabled ? 'pill-completed' : 'pill-self'}`}>
                  {settings.pinEnabled ? 'Увімкнено' : 'Вимкнено'}
                </span>
              </div>

              {settings.pinEnabled ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLockNow();
                    }}
                    className="btn-secondary text-xs"
                  >
                    <Lock className="h-4 w-4" strokeWidth={1.5} />
                    Заблокувати зараз
                  </button>
                  <button
                    type="button"
                    onClick={handleDisablePin}
                    className="btn-secondary text-xs"
                    style={{ color: 'var(--danger-text)' }}
                  >
                    <ShieldOff className="h-4 w-4" strokeWidth={1.5} />
                    Вимкнути PIN
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSavePin} className="space-y-2.5">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Необов'язково. Зберігається локально у вигляді SHA-256 хешу.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      className="input-field num min-h-10 text-center text-sm"
                      placeholder="4 цифри"
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      className="input-field num min-h-10 text-center text-sm"
                      placeholder="Повтори PIN"
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={pinDraft.length !== 4 || pinConfirm.length !== 4}
                    className="btn-secondary w-full text-xs"
                  >
                    Увімкнути PIN-код
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Backup & Export */}
        {tab === 'backup' && (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Усі дані зберігаються локально на цьому пристрої. Регулярно роби резервну копію в JSON,
              щоб легко перенести базу на інший пристрій або відновити її після очищення браузера.
            </p>

            {backupMessage && (
              <div
                className="flex items-center gap-2 rounded-[10px] px-3.5 py-2.5 text-xs font-medium"
                style={{
                  backgroundColor:
                    backupMessage.type === 'ok' ? 'var(--accent)' : 'var(--danger-bg)',
                  color:
                    backupMessage.type === 'ok' ? 'var(--accent-text)' : 'var(--danger-text)',
                }}
              >
                {backupMessage.type === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />}
                <span>{backupMessage.text}</span>
              </div>
            )}

            <div className="card-subtle space-y-2.5 p-3.5">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Повна резервна копія (усі таблиці)
              </p>
              <button type="button" onClick={handleExportJson} className="btn-primary w-full">
                <Download className="h-4 w-4" strokeWidth={1.5} />
                Експорт JSON
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary w-full"
              >
                <Upload className="h-4 w-4" strokeWidth={1.5} />
                Імпорт JSON (відновити базу)
              </button>
            </div>

            <div className="card-subtle space-y-2.5 p-3.5">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Таблиця сесій і фінансів (Excel / Google Sheets)
              </p>
              <button type="button" onClick={handleExportCsv} className="btn-secondary w-full">
                <FileSpreadsheet className="h-4 w-4" strokeWidth={1.5} />
                Експорт CSV
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
