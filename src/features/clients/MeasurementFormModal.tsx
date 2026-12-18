import { useEffect, useState } from 'react';
import { db, newId } from '../../db/database';
import { MEASUREMENT_FIELDS, type MeasurementField } from '../../domain/calculations';
import { toDateKey } from '../../domain/dates';
import { Modal } from '../../components/ui';

interface MeasurementFormModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
}

export function MeasurementFormModal({ open, onClose, clientId }: MeasurementFormModalProps) {
  const [date, setDate] = useState(toDateKey());
  const [values, setValues] = useState<Record<MeasurementField, string>>({
    weight: '',
    chest: '',
    belly: '',
    waist: '',
    hips: '',
    thigh: '',
  });
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setDate(toDateKey());
    setValues({ weight: '', chest: '', belly: '', waist: '', hips: '', thigh: '' });
    setNotes('');
  }, [open]);

  const hasAnyValue =
    Object.values(values).some((v) => v.trim() !== '') || notes.trim() !== '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAnyValue) return;

    const parseOpt = (raw: string): number | undefined => {
      const trimmed = raw.trim().replace(',', '.');
      if (!trimmed) return undefined;
      const num = Number(trimmed);
      return Number.isFinite(num) && num > 0 ? Math.round(num * 10) / 10 : undefined;
    };

    await db.measurements.add({
      id: newId(),
      clientId,
      date,
      weight: parseOpt(values.weight),
      chest: parseOpt(values.chest),
      belly: parseOpt(values.belly),
      waist: parseOpt(values.waist),
      hips: parseOpt(values.hips),
      thigh: parseOpt(values.thigh),
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Нові заміри тіла"
      footer={
        <button
          type="submit"
          form="measurement-form"
          disabled={!hasAnyValue}
          className="btn-primary w-full"
        >
          Зберегти заміри
        </button>
      }
    >
      <form id="measurement-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Дата
          </label>
          <input
            type="date"
            className="input-field"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {MEASUREMENT_FIELDS.map(({ key, label, unit }) => (
            <div key={key}>
              <label
                className="mb-1 block text-xs font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                {label}, {unit}
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                inputMode="decimal"
                className="input-field"
                placeholder="0.0"
                value={values[key]}
                onChange={(e) =>
                  setValues((prev) => ({ ...prev, [key]: e.target.value }))
                }
              />
            </div>
          ))}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Нотатки · необов'язково
          </label>
          <textarea
            rows={2}
            className="input-field resize-none"
            placeholder="Самопочуття, коментар…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
