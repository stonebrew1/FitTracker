# Spec 00: Architecture, Data Model & Theme System

## 1. Stack & Deployment
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `lucide-react`
- **Local DB:** `dexie` (IndexedDB, 100% offline, instant queries for 1,000+ records)
- **PWA:** `vite-plugin-pwa` (autoUpdate Service Worker, webmanifest, iOS `apple-mobile-web-app-capable`, touch icons)
- **Tests:** `vitest` for domain calculations, validation, backup/restore, and DB workflows
- **Hosting:** GitHub Pages with base `/FitTracker/` (`https://stonebrew1.github.io/FitTracker/`)

## 2. Theme System (NFR-01, NFR-09)
- Stored in `localStorage` (`trainer_meow_theme`: `'pastel' | 'bw'`) and applied via `<html data-theme="pastel|bw">` before React mounts (zero flicker, <50 ms toggle).
- **Pastel (default):**
  - App background: `#FDECEF`
  - Surface / cards: `#FFFFFF`, border `#F8D7E3`, subtle shadow `0 4px 12px rgba(0,0,0,0.04)`
  - Primary / done / paid accent: `#D9F0E1` (with `#1F5135` text for WCAG AA >= 4.5:1)
  - Planned badge: `#F8D7E3` (with `#7A2848` text)
  - Primary text: `#2D3748`, muted text: `#5A6577`
- **BW («ЧБ» monochrome dark):**
  - App background: `#0D0D0D`
  - Surface / cards: `#1E1E1E`, border `#2D2D2D`
  - Primary text: `#FFFFFF`, muted text: `#C4C4C4`
  - Primary button: `#FFFFFF` bg with `#0D0D0D` text; zero pink/green hues anywhere.

## 3. Navigation & Layout Shell
- **Top Header (sticky on all screens):**
  - Brand mark + `trainer.meow`
  - Compact saved indicator (`Збережено`)
  - Instant 1-tap `ЧБ` toggle button
  - Settings gear icon (work hours, PIN, JSON/CSV backup)
- **Bottom Tab Bar (mobile, 4 tabs, >=44px tap targets) / Left Rail or Top Nav (desktop >=1024px):**
  1. `Розклад` (Calendar)
  2. `Клієнти` (Users)
  3. `Фінанси` (Wallet)
  4. `Мої` (Dumbbell — isolated personal workouts)

## 4. IndexedDB Schema (`src/db/schema.ts`)
- `clients`: `id, name, status, createdAt`
  - Fields: `id`, `name` (required), `phone?`, `rate` (number, UAH), `status` (`'active' | 'paused' | 'archived'`), `goal?` (`ClientGoal`), `notes?`, `createdAt`
- `measurements`: `id, clientId, date, [clientId+date]`
  - Fields: `id`, `clientId`, `date` (`YYYY-MM-DD`), `weight?`, `chest?`, `belly?`, `waist?`, `hips?`, `thigh?`, `notes?`, `createdAt`
- `scheduleEntries`: `id, date, status, ownerType`
  - Fields: `id`, `ownerType` (`'client' | 'self'`), `sessionType` (`'personal' | 'split' | 'trio' | 'self'`), `clientIds: string[]` (1/2/3 for client sessions, `[]` for self), `date` (`YYYY-MM-DD`), `startTime` (`HH:mm`), `endTime` (`HH:mm`), `status` (`'planned' | 'completed' | 'cancelled' | 'rescheduled'`), `price` (number, shared for split/trio, `0` for self), `isPaid` (boolean), `title?` (focus label for self sessions), `createdAt`
- `workoutLogs`: `id, scheduleEntryId, clientId, ownerType, date, [clientId+date]`
  - Fields: `id`, `scheduleEntryId?`, `clientId?` (`null` for self), `ownerType` (`'client' | 'self'`), `date`, `startTime?`, `endTime?`, `notes?`, `exercises: LoggedExercise[]`, `updatedAt`
  - Embedded `LoggedExercise`: `{ id, name, sets: { id, weight: number, reps: number, comment?: string }[] }` (embedded in `WorkoutLog` for atomic 1-write autosave and fast lookup).
- `workoutDrafts`: `id, clientId, status, isTemplate, updatedAt`
  - Fields: `id`, `clientId?` (`null` for reusable templates), `isTemplate: boolean`, `title`, `status` (`'draft' | 'ready' | 'applied'`), `exercises: DraftExercise[]` (`{ id, name, plannedSets, targetReps, targetWeight?, instructions? }`), `updatedAt`
- `dayCompletions`: `date` (primary key `YYYY-MM-DD`)
  - Fields: `date`, `isCompleted`, `totalSessions`, `totalIncome`, `completedAt`
- `settings`: `id` (`'default'`)
  - Fields: `id`, `currency` (`'грн'`), `workStart` (`'07:00'`), `workEnd` (`'22:00'`), `slotStepMinutes` (`30 | 60`), `pinEnabled` (boolean), `pinHash?` (SHA-256 hex)

## 5. Acceptance Criteria
- Switching Pastel ↔ BW updates all screens instantly with zero page reload and persists across refreshes.
- All interactive controls are >= 44px tall on mobile (`>= 360px` width).
- Data persists cleanly in IndexedDB across browser reloads and offline mode.
