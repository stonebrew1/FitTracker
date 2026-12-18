import { useEffect, useState } from 'react';
import { db, newId } from '../../db/database';
import { MEASUREMENT_FIELDS, type MeasurementField } from '../../domain/calculations';
import { toDateKey } from '../../domain/dates';
import type { BodyMeasurement } from '../../types';
import { Modal } from '../../components/ui';

interface MeasurementFormModalProps {
  open: boolean;
  onClose: () => void;
  clientId: string;
  editingMeasurement?: BodyMeasurement | null;
}

const EMPTY_VALUES: Record<MeasurementField, string> = {
  weight: '',
  chest: '',
  belly: '',
  waist: '',
  hips: '',
  thigh: '',
};

export function MeasurementFormModal({
  open,
  onClose,
  clientId,
  editingMeasurement,
}: MeasurementFormModalProps) {
  const [date, setDate] = useState(toDateKey());
  const [values, setValues] = useState<Record<MeasurementField, string>>(EMPTY_VALUES);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingMeasurement) {
      setDate(editingMeasurement.date);
      setValues({
        weight: editingMeasurement.weight !== undefined ? String(editingMeasurement.weight) : '',
        chest: editingMeasurement.chest !== undefined ? String(editingMeasurement.chest) : '',
        belly: editingMeasurement.belly !== undefined ? String(editingMeasurement.belly) : '',
        waist: editingMeasurement.waist !== undefined ? String(editingMeasurement.waist) : '',
        hips: editingMeasurement.hips !== undefined ? String(editingMeasurement.hips) : '',
        thigh: editingMeasurement.thigh !== undefined ? String(editingMeasurement.thigh) : '',
      });
      setNotes(editingMeasurement.notes ?? '');
    } else {
      setDate(toDateKey());
      setValues(EMPTY_VALUES);
      setNotes('');
    }
  }, [open, editingMeasurement]);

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

    const payload = {
      date,
      weight: parseOpt(values.weight),
      chest: parseOpt(values.chest),
      belly: parseOpt(values.belly),
      waist: parseOpt(values.waist),
      hips: parseOpt(values.hips),
      thigh: parseOpt(values.thigh),
      notes: notes.trim() || undefined,
    };

    if (editingMeasurement) {
      await db.measurements.update(editingMeasurement.id, payload);
    } else {
      await db.measurements.add({
        id: newId(),
        clientId,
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
      title={editingMeasurement ? 'Редагувати заміри' : 'Нові заміри тіла'}
      footer={
        <button
          type="submit"
          form="measurement-form"
          disabled={!hasAnyValue}
          className="btn-primary w-full"
        >
          {editingMeasurement ? 'Зберегти зміни' : 'Зберегти заміри'}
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
