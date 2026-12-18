import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Plus, Search } from 'lucide-react';
import { db } from '../../db/database';
import { formatMoney } from '../../domain/calculations';
import { formatShortDateUk, getInitials } from '../../domain/dates';
import { CLIENT_GOAL_LABELS, type Client, type ClientStatus } from '../../types';
import { EmptyState } from '../../components/ui';
import { ClientFormModal } from './ClientFormModal';
import { ClientDetailView } from './ClientDetailView';

interface ClientsViewProps {
  currency: string;
  selectedClientId: string | null;
  onSelectClient: (clientId: string | null) => void;
  onOpenWorkoutLog: (workoutLogId: string) => void;
  onBookSessionForClient: (client: Client) => void;
}

const STATUS_TABS: { id: ClientStatus; label: string }[] = [
  { id: 'active', label: 'Активні' },
  { id: 'paused', label: 'На паузі' },
  { id: 'archived', label: 'Архів' },
];

export function ClientsView({
  currency,
  selectedClientId,
  onSelectClient,
  onOpenWorkoutLog,
  onBookSessionForClient,
}: ClientsViewProps) {
  const [statusFilter, setStatusFilter] = useState<ClientStatus>('active');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim().toLowerCase()), 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const clients = useLiveQuery(() => db.clients.orderBy('name').toArray(), [], []);
  const allLogs = useLiveQuery(
    () => db.workoutLogs.where('ownerType').equals('client').toArray(),
    [],
    []
  );

  const lastWorkoutByClient = useMemo(() => {
    const map: Record<string, string> = {};
    for (const log of allLogs) {
      if (!log.clientId) continue;
      if (!map[log.clientId] || log.date > map[log.clientId]) {
        map[log.clientId] = log.date;
      }
    }
    return map;
  }, [allLogs]);

  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      if (c.status !== statusFilter) return false;
      if (!debouncedSearch) return true;
      return c.name.toLowerCase().includes(debouncedSearch);
    });
  }, [clients, statusFilter, debouncedSearch]);

  if (selectedClientId) {
    return (
      <ClientDetailView
        clientId={selectedClientId}
        currency={currency}
        onBack={() => onSelectClient(null)}
        onOpenWorkoutLog={onOpenWorkoutLog}
        onBookSessionForClient={onBookSessionForClient}
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-medium">Клієнти</h1>
        <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" strokeWidth={1.5} />
          Клієнт
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
          strokeWidth={1.5}
          style={{ color: 'var(--text-muted)' }}
        />
        <input
          type="search"
          className="input-field pl-10 text-sm"
          placeholder="Пошук за іменем"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>

      {/* Status filter pills */}
      <div className="segmented grid grid-cols-3 gap-1">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.id;
          const count = clients.filter((c) => c.status === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className="segmented-item text-xs sm:text-sm"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-muted)',
              }}
            >
              {tab.label} <span className="num opacity-75">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Client Cards */}
      {filteredClients.length === 0 ? (
        <EmptyState
          title={debouncedSearch ? 'Нікого не знайдено' : 'Список клієнтів порожній'}
          description={
            debouncedSearch
              ? 'Спробуй інший пошуковий запит або перемкни вкладку статусу.'
              : 'Додай першого підопічного, щоб вести його розклад, заміри та робочі ваги.'
          }
          action={
            !debouncedSearch && statusFilter === 'active' ? (
              <button type="button" onClick={() => setAddOpen(true)} className="btn-primary">
                <Plus className="h-4 w-4" /> Додати клієнта
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredClients.map((client) => {
            const lastDate = lastWorkoutByClient[client.id];
            return (
              <button
                key={client.id}
                type="button"
                onClick={() => onSelectClient(client.id)}
                className="card flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-[background-color,transform] duration-150 active:scale-[0.99]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] text-sm font-medium"
                    style={{ backgroundColor: 'var(--planned-bg)', color: 'var(--planned-text)' }}
                  >
                    {getInitials(client.name)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{client.name}</p>
                    <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                      {lastDate
                        ? `Останнє тренування: ${formatShortDateUk(lastDate)}`
                        : 'Ще не було тренувань'}
                      {client.goal ? ` · ${CLIENT_GOAL_LABELS[client.goal]}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {client.rate > 0 && (
                    <span className="num text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      {formatMoney(client.rate, currency)}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                </div>
              </button>
            );
          })}
        </div>
      )}

      <ClientFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        currency={currency}
      />
    </div>
  );
}
