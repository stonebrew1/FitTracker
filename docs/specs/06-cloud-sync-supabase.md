# Spec 06: Offline-First Cloud Sync (Supabase Free)

## 1. Goal & Principles
- Keep **trainer.meow** 100% offline-first: every read/write hits local IndexedDB (`Dexie`) first so the gym experience is instantaneous even with zero reception.
- Automatically synchronize the trainer's entire database between **iPhone PWA** and **Desktop browser** whenever online and signed in.
- Zero vendor lock-in or breaking change: if unauthenticated (or before Supabase secrets are configured), the app behaves identically in local-only mode.

## 2. Authentication (iOS PWA Safe)
- **Email + Password** via Supabase Auth (`signInWithPassword` / `signUp` / `signOut`).
- Avoids Magic Link redirect issues on iOS Home Screen PWAs where mail links open Safari instead of the standalone PWA.
- Credentials live in build-time environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, with legacy `VITE_SUPABASE_ANON_KEY` fallback) injected via GitHub Repository Secrets in `.github/workflows/deploy.yml` (and `.env.local` for local dev). Never expose Supabase `secret` keys in the client.

## 3. Supabase Schema & Security (`supabase/schema.sql`)
- Single table `public.trainer_snapshots`:
  - `user_id uuid primary key references auth.users(id) on delete cascade`
  - `payload jsonb not null` (reuses validated `BackupPayload` v1 format covering all 8 Dexie tables)
  - `updated_at timestamptz not null default now()`
- **Row Level Security (RLS)** enabled and enforced: `auth.uid() = user_id` for SELECT, INSERT, UPDATE, DELETE.

## 4. Sync Engine & Conflict Handling (`src/sync/cloudSync.ts`)
- Local sync metadata stored in `localStorage` (`trainer_meow_sync_meta`): `{ lastSyncedAt, localDirtyAt }`.
- Dexie table mutation hooks (`creating`, `updating`, `deleting`) mark `localDirtyAt` on any local edit (suppressed while applying a remote pull) and trigger a debounced (`1800 ms`) push when signed in and online.
- Sync also runs on: sign-in, app mount, `window.online`, and `document.visibilitychange` (returning to the app on iPhone).
- **Deterministic Sync Decision (`decideSyncAction`):**
  - No remote snapshot exists → `push` (uploads existing local data safely).
  - Remote `updated_at > lastSyncedAt` and local is clean → `pull` (imports remote snapshot atomically into Dexie).
  - Local is dirty and remote has not advanced since `lastSyncedAt` → `push`.
  - Both local is dirty AND remote advanced since `lastSyncedAt` → `conflict` (never silently overwrites; prompts user to choose «Залишити цей пристрій» or «Завантажити з хмари»).
  - Otherwise → `noop`.

## 5. UI & Status
- Header live status dot shows: `Збережено` (local-only), `Збереження`, `Синхронізовано`, `Синхронізація…`, `Офлайн`, or `Конфлікт`.
- Settings → **Хмара і бекап** houses Sign In / Sign Up, sync status, manual `Синхронізувати зараз`, conflict resolver, `Вийти`, and local JSON/CSV export/import.

## 6. Acceptance Criteria
- Unit tests verify all `decideSyncAction` branches (initial push, pull, push, conflict, noop) and snapshot push/pull integration.
- Production build compiles cleanly both with and without `VITE_SUPABASE_*` env vars.
