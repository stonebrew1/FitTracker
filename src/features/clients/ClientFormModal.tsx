import { useEffect, useState } from 'react';
import { db, newId } from '../../db/database';
import {
  CLIENT_GOALS,
  type Client,
  type ClientGoal,
  type ClientStatus,
} from '../../types';
import { Modal } from '../../components/ui';

interface ClientFormModalProps {
  open: boolean;
  onClose: () => void;
  editingClient?: Client | null;
  currency: string;
}

const STATUS_OPTIONS: { value: ClientStatus; label: string }[] = [
  { value: 'active', label: 'Активний' },
  { value: 'paused', label: 'На паузі' },
  { value: 'archived', label: 'Архів' },
];

export function ClientFormModal({
  open,
  onClose,
  editingClient,
  currency,
}: ClientFormModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [telegram, setTelegram] = useState('');
  const [instagram, setInstagram] = useState('');
  const [rate, setRate] = useState('');
  const [status, setStatus] = useState<ClientStatus>('active');
  const [goal, setGoal] = useState<ClientGoal | undefined>(undefined);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingClient) {
      setName(editingClient.name);
      setPhone(editingClient.phone ?? '');
      setTelegram(editingClient.telegram ?? '');
      setInstagram(editingClient.instagram ?? '');
      setRate(editingClient.rate ? String(editingClient.rate) : '');
      setStatus(editingClient.status);
      setGoal(editingClient.goal);
      setNotes(editingClient.notes ?? '');
    } else {
      setName('');
      setPhone('');
      setTelegram('');
      setInstagram('');
      setRate('');
      setStatus('active');
      setGoal(undefined);
      setNotes('');
    }
  }, [open, editingClient]);

  const normalizeHandle = (raw: string): string | undefined => {
    const cleaned = raw.trim().replace(/^@+/, '');
    return cleaned ? `@${cleaned}` : undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const parsedRate = Math.max(0, Number(rate) || 0);
    const payload = {
      name: trimmed,
      phone: phone.trim() || undefined,
      telegram: normalizeHandle(telegram),
      instagram: normalizeHandle(instagram),
      rate: parsedRate,
      status,
      goal,
      notes: notes.trim() || undefined,
    };

    if (editingClient) {
      await db.clients.update(editingClient.id, payload);
    } else {
      await db.clients.add({
        id: newId(),
        ...payload,
        createdAt: new Date().toISOString(),
      });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingClient ? 'Редагувати клієнта' : 'Новий клієнт'}
      footer={
        <button
          type="submit"
          form="client-form"
          disabled={!name.trim()}
          className="btn-primary w-full"
        >
          {editingClient ? 'Зберегти зміни' : 'Додати клієнта'}
        </button>
      }
    >
      <form id="client-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Ім'я *
          </label>
          <input
            type="text"
            className="input-field"
            placeholder="Наприклад, Оксана Гнатюк"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Телефон · необов'язково
          </label>
          <input
            type="tel"
            className="input-field"
            placeholder="+380"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Telegram · необов'язково
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="@username"
              value={telegram}
              onChange={(e) => setTelegram(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Instagram · необов'язково
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="@username"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Ціна за тренування, {currency} · необов'язково
          </label>
          <input
            type="number"
            min="0"
            step="10"
            inputMode="decimal"
            className="input-field"
            placeholder="Наприклад, 500"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            Автоматично підставляється при записі в розклад.
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Мета · необов'язково
          </label>
          <div className="grid grid-cols-2 gap-2">
            {CLIENT_GOALS.map((g) => {
              const selected = goal === g.value;
              return (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => setGoal(selected ? undefined : g.value)}
                  className="min-h-11 rounded-xl border px-3 py-2 text-center text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: selected ? 'var(--accent)' : 'var(--surface-2)',
                    color: selected ? 'var(--accent-text)' : 'var(--text)',
                    borderColor: selected ? 'var(--accent-strong)' : 'var(--border)',
                  }}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        {editingClient && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Статус
            </label>
            <div className="grid grid-cols-3 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const selected = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    className="min-h-11 rounded-xl border px-2 text-sm font-medium"
                    style={{
                      backgroundColor: selected ? 'var(--accent)' : 'var(--surface-2)',
                      color: selected ? 'var(--accent-text)' : 'var(--text)',
                      borderColor: selected ? 'var(--accent-strong)' : 'var(--border)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Нотатки / травми · необов'язково
          </label>
          <textarea
            rows={3}
            className="input-field resize-none"
            placeholder="Особливості здоров'я, вподобання, протипоказання…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
