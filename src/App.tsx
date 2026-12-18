import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, ensureSettings } from './db/database';
import { useTheme } from './hooks/useTheme';
import { Layout } from './components/Layout';
import { EmptyState } from './components/ui';
import { ClientsView } from './features/clients/ClientsView';
import type { Client, MainTab } from './types';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<MainTab>('clients');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void ensureSettings();
  }, []);

  const settings = useLiveQuery(() => db.settings.get('default'), [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS;

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3000);
  };

  const handleOpenWorkoutLog = (workoutLogId: string) => {
    showNotice(`Щоденник тренування (${workoutLogId.slice(0, 6)}…) буде підключено у Spec 03.`);
  };

  const handleBookSessionForClient = (client: Client) => {
    showNotice(`Запис у розклад для «${client.name}» буде підключено у Spec 02.`);
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        if (tab !== 'clients') setSelectedClientId(null);
      }}
      theme={theme}
      onToggleTheme={toggleTheme}
      onOpenSettings={() => showNotice('Налаштування, PIN та JSON/CSV бекап будуть реалізовані у Spec 05.')}
      saveStatus="saved"
    >
      {notice && (
        <div
          className="card-subtle mb-4 px-4 py-3 text-sm font-medium"
          role="status"
        >
          {notice}
        </div>
      )}

      {activeTab === 'clients' && (
        <ClientsView
          currency={settings.currency}
          selectedClientId={selectedClientId}
          onSelectClient={setSelectedClientId}
          onOpenWorkoutLog={handleOpenWorkoutLog}
          onBookSessionForClient={handleBookSessionForClient}
        />
      )}

      {activeTab === 'schedule' && (
        <EmptyState
          title="Розклад (Spec 02)"
          description="Тижнева сітка, мобільний вигляд дня, запис Персональне / Спліт / Тріо та кнопка «Завершити день» — наступний спек."
        />
      )}

      {activeTab === 'finances' && (
        <EmptyState
          title="Фінанси (Spec 04)"
          description="Дохід за день / тиждень / місяць, середній чек, боржники та графік виручки — у Spec 04."
        />
      )}

      {activeTab === 'my' && (
        <EmptyState
          title="Мої тренування (Spec 04)"
          description="Ізольований особистий щоденник тренера з рекордами — у Spec 04."
        />
      )}
    </Layout>
  );
}
export default App;
