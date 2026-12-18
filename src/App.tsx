import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, ensureSettings } from './db/database';
import { useTheme } from './hooks/useTheme';
import { Layout } from './components/Layout';
import { EmptyState } from './components/ui';
import { ClientsView } from './features/clients/ClientsView';
import { ScheduleView } from './features/schedule/ScheduleView';
import {
  WorkoutLoggerView,
  type ActiveWorkoutContext,
} from './features/workout/WorkoutLoggerView';
import { ExerciseCatalogModal } from './features/exercises/ExerciseCatalogModal';
import type { Client, MainTab, ScheduleEntry } from './types';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<MainTab>('schedule');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [preselectedBookingClient, setPreselectedBookingClient] = useState<Client | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutContext | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  useEffect(() => {
    void ensureSettings();
  }, []);

  const settings =
    useLiveQuery(() => db.settings.get('default'), [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS;

  const handleOpenWorkoutLog = (workoutLogId: string) => {
    setActiveWorkout({ workoutLogId });
  };

  const handleOpenSessionWorkout = (entry: ScheduleEntry) => {
    setActiveWorkout({ scheduleEntryId: entry.id });
  };

  const handleBookSessionForClient = (client: Client) => {
    setPreselectedBookingClient(client);
    setActiveTab('schedule');
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveWorkout(null);
        setActiveTab(tab);
        if (tab !== 'clients') setSelectedClientId(null);
      }}
      theme={theme}
      onToggleTheme={toggleTheme}
      onOpenSettings={() => setCatalogOpen(true)}
      saveStatus={saveStatus}
    >
      {activeWorkout ? (
        <WorkoutLoggerView
          context={activeWorkout}
          onClose={() => setActiveWorkout(null)}
          onSaveStatusChange={setSaveStatus}
          onOpenExerciseCatalog={() => setCatalogOpen(true)}
        />
      ) : (
        <>
          {activeTab === 'schedule' && (
            <ScheduleView
              settings={settings}
              preselectedClient={preselectedBookingClient}
              onClearPreselectedClient={() => setPreselectedBookingClient(null)}
              onOpenSessionWorkout={handleOpenSessionWorkout}
            />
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
        </>
      )}

      <ExerciseCatalogModal open={catalogOpen} onClose={() => setCatalogOpen(false)} />
    </Layout>
  );
}
export default App;
