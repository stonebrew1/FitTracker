import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, ensureSettings } from './db/database';
import { useTheme } from './hooks/useTheme';
import { useCloudSync } from './hooks/useCloudSync';
import { Layout } from './components/Layout';
import { ClientsView } from './features/clients/ClientsView';
import { ScheduleView } from './features/schedule/ScheduleView';
import {
  WorkoutLoggerView,
  type ActiveWorkoutContext,
} from './features/workout/WorkoutLoggerView';
import { FinancesView } from './features/finances/FinancesView';
import { MyWorkoutsView } from './features/my/MyWorkoutsView';
import {
  SettingsModal,
  type SettingsTab,
} from './features/settings/SettingsModal';
import { PinLockScreen } from './features/settings/PinLockScreen';
import type { Client, MainTab, ScheduleEntry } from './types';

export function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const cloud = useCloudSync();
  const [activeTab, setActiveTab] = useState<MainTab>('schedule');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [preselectedBookingClient, setPreselectedBookingClient] = useState<Client | null>(null);
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutContext | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('exercises');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [settingsReady, setSettingsReady] = useState(false);

  useEffect(() => {
    void ensureSettings().finally(() => setSettingsReady(true));
  }, []);

  const storedSettings = useLiveQuery(() => db.settings.get('default'), [], undefined);
  const settings = storedSettings ?? DEFAULT_SETTINGS;

  // Prevent flashing private data before IndexedDB settings load
  if (!settingsReady) {
    return <div className="min-h-dvh" style={{ backgroundColor: 'var(--bg)' }} />;
  }

  if (settings.pinEnabled && settings.pinHash && !pinUnlocked) {
    return (
      <PinLockScreen
        expectedHash={settings.pinHash}
        onUnlocked={() => setPinUnlocked(true)}
      />
    );
  }

  const openSettings = (initial: SettingsTab) => {
    setSettingsTab(initial);
    setSettingsOpen(true);
  };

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
      onOpenSettings={() => openSettings('exercises')}
      onOpenCloudStatus={() => openSettings('backup')}
      saveStatus={saveStatus}
      cloudState={cloud.syncState}
    >
      {activeWorkout ? (
        <WorkoutLoggerView
          context={activeWorkout}
          onClose={() => setActiveWorkout(null)}
          onSaveStatusChange={setSaveStatus}
          onOpenExerciseCatalog={() => openSettings('exercises')}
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

          {activeTab === 'finances' && <FinancesView currency={settings.currency} />}

          {activeTab === 'my' && (
            <MyWorkoutsView
              onOpenWorkoutLog={handleOpenWorkoutLog}
              onOpenSessionWorkout={handleOpenSessionWorkout}
            />
          )}
        </>
      )}

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        theme={theme}
        cloud={cloud}
        onSetTheme={setTheme}
        onLockNow={() => setPinUnlocked(false)}
        onClose={() => setSettingsOpen(false)}
      />
    </Layout>
  );
}
export default App;
