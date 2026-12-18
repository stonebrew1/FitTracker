# trainer.meow — SDD Specifications Index

Spec-Driven Development plan for **trainer.meow** (offline-first personal trainer PWA, deployed to GitHub Pages `/FitTracker/`).

| # | Spec | Scope |
|---|------|-------|
| 00 | [Architecture & Data Model](./00-architecture-and-data.md) | Stack, IndexedDB schema (Dexie), Pastel + BW themes, navigation shell, PWA setup |
| 01 | [Clients, Measurements & Drafts](./01-clients-measurements-drafts.md) | Client CRM, body measurements + deltas + weight chart, workout drafts & templates |
| 02 | [Schedule & Day Completion](./02-schedule-and-day-close.md) | Mobile day view + desktop 7-day grid, Personal/Split/Trio booking, «Завершити день» |
| 03 | [Workout Logger](./03-workout-logger.md) | Per-client sets/reps/weights inside sessions, previous weight hints, `+1 підхід`, exercise history |
| 04 | [Finances & My Workouts](./04-finances-and-my-workouts.md) | Day/Week/Month KPIs, debtors, bar chart, isolated personal trainer workout log |
| 05 | [Settings, PIN, Backup & Deploy](./05-settings-pin-backup-pwa.md) | Optional 4-digit PIN, JSON export/import + CSV export, PWA offline & GitHub Pages workflow |
| 06 | [Cloud Sync (Supabase Free)](./06-cloud-sync-supabase.md) | Offline-first Email+Password sync between iPhone & PC with RLS & conflict guard |
