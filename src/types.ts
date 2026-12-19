export type ThemeMode = 'pastel' | 'bw';

export type ClientStatus = 'active' | 'paused' | 'archived';

export type ClientGoal =
  | 'glutes_legs'
  | 'mass'
  | 'strength'
  | 'weight_loss'
  | 'tone'
  | 'health';

export const CLIENT_GOALS: { value: ClientGoal; label: string }[] = [
  { value: 'glutes_legs', label: 'Сідниці й ноги' },
  { value: 'mass', label: 'Маса' },
  { value: 'strength', label: 'Сила' },
  { value: 'weight_loss', label: 'Схуднення' },
  { value: 'tone', label: 'Загальний тонус' },
  { value: 'health', label: "Здоров'я, відновлення" },
];

export const CLIENT_GOAL_LABELS: Record<ClientGoal, string> = Object.fromEntries(
  CLIENT_GOALS.map((g) => [g.value, g.label])
) as Record<ClientGoal, string>;

export interface Client {
  id: string;
  name: string;
  phone?: string;
  telegram?: string;
  instagram?: string;
  rate: number;
  status: ClientStatus;
  goal?: ClientGoal;
  notes?: string;
  createdAt: string;
}

export interface BodyMeasurement {
  id: string;
  clientId: string;
  date: string; // YYYY-MM-DD
  weight?: number;
  chest?: number; // груди
  belly?: number; // живіт
  waist?: number; // талія
  hips?: number; // бедра
  thigh?: number; // стегно
  notes?: string;
  createdAt: string;
}

export type ClientSessionType = 'personal' | 'split' | 'trio' | 'strength';

export type SessionType = ClientSessionType | 'self';

export const CLIENT_SESSION_TYPES: ClientSessionType[] = [
  'personal',
  'split',
  'trio',
  'strength',
];

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  personal: 'Персональне',
  split: 'Спліт (2)',
  trio: 'Тріо (3)',
  strength: 'Силове',
  self: 'Особисте',
};

export const SESSION_REQUIRED_CLIENTS: Record<SessionType, number> = {
  personal: 1,
  split: 2,
  trio: 3,
  strength: 0, // Group workout: optional clients
  self: 0,
};

export interface SessionPrices {
  personal: number;
  split: number;
  trio: number;
  strength: number;
}

export type SessionStatus = 'planned' | 'completed' | 'cancelled' | 'rescheduled';

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  planned: 'Заплановано',
  completed: 'Виконано',
  cancelled: 'Скасовано',
  rescheduled: 'Перенесено',
};

export interface ScheduleEntry {
  id: string;
  ownerType: 'client' | 'self';
  sessionType: SessionType;
  clientIds: string[];
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status: SessionStatus;
  price: number;
  isPaid: boolean;
  title?: string; // Focus / muscle group for self workouts
  createdAt: string;
}

export interface ExerciseCatalogItem {
  id: string;
  name: string;
  muscleGroup?: string;
  info?: string; // Target muscles & execution technique
  createdAt: string;
}

export const MUSCLE_GROUPS = [
  'Ноги / Сідниці',
  'Спина',
  'Груди',
  'Плечі',
  'Руки',
  'Кор',
  'Кардіо / Інше',
] as const;

export interface WorkoutSet {
  id: string;
  weight: number;
  reps: number;
  comment?: string;
}

export interface LoggedExercise {
  id: string;
  name: string;
  sets: WorkoutSet[];
}

export interface WorkoutLog {
  id: string;
  scheduleEntryId?: string;
  clientId: string | null; // null for self workouts
  ownerType: 'client' | 'self';
  date: string; // YYYY-MM-DD
  startTime?: string;
  endTime?: string;
  title?: string;
  notes?: string;
  exercises: LoggedExercise[];
  updatedAt: string;
}

export interface DraftExercise {
  id: string;
  name: string;
  plannedSets: number;
  targetReps: number;
  targetWeight?: number;
  instructions?: string;
}

export type DraftStatus = 'draft' | 'ready' | 'applied';

export const DRAFT_STATUS_LABELS: Record<DraftStatus, string> = {
  draft: 'Чернетка',
  ready: 'Готово',
  applied: 'Перенесено',
};

export interface WorkoutDraft {
  id: string;
  clientId: string | null; // null for shared template
  isTemplate: boolean;
  title: string;
  status: DraftStatus;
  exercises: DraftExercise[];
  updatedAt: string;
}

export interface DayCompletion {
  date: string; // YYYY-MM-DD (primary key)
  isCompleted: boolean;
  totalSessions: number;
  totalIncome: number;
  completedAt: string;
}

export interface AppSettings {
  id: 'default';
  currency: string;
  workStart: string; // HH:mm
  workEnd: string; // HH:mm
  slotStepMinutes: 30 | 60;
  pinEnabled: boolean;
  pinHash?: string;
  sessionPrices: SessionPrices;
}

export interface BackupData {
  clients: Client[];
  measurements: BodyMeasurement[];
  scheduleEntries: ScheduleEntry[];
  workoutLogs: WorkoutLog[];
  workoutDrafts: WorkoutDraft[];
  dayCompletions: DayCompletion[];
  settings: AppSettings[];
  exerciseCatalog?: ExerciseCatalogItem[];
}

export interface BackupPayload {
  version: 1;
  app: 'trainer.meow';
  exportedAt: string;
  data: BackupData;
}

export type MainTab = 'schedule' | 'clients' | 'finances' | 'my';
