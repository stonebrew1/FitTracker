# Spec 05: Settings, Optional PIN, Backup/Restore & PWA Deploy

## 1. Settings Panel
- Accessible via gear icon in the top header:
  - `Робочі години сітки`: `workStart` (default `07:00`) and `workEnd` (default `22:00`), `Крок слоту` (`30` / `60` хв).
  - `Валюта`: default `грн` (editable).
  - `Тема`: Pastel / ЧБ synced with header toggle.

## 2. Optional 4-Digit PIN Lock (`NFR-07`)
- Off by default (`pinEnabled: false`).
- User can enable PIN in Settings by entering + confirming a 4-digit code; stored as SHA-256 hash (`crypto.subtle.digest`) in IndexedDB/localStorage (never plaintext).
- When enabled, launching the app shows a clean numeric PIN pad (44px+ buttons) before revealing data; supports disabling or changing PIN from Settings after unlock.

## 3. Data Export & Import (`NFR-08`)
- **JSON Full Backup:**
  - 1-click `Експорт JSON` downloads `trainer-meow-backup-YYYY-MM-DD.json` with `{ version: 1, exportedAt, data: { clients, measurements, scheduleEntries, workoutLogs, workoutDrafts, dayCompletions, settings } }`.
  - `Імпорт JSON` validates structure before replacing IndexedDB inside a single Dexie transaction (prevents partial corruption on invalid files).
- **CSV Export:**
  - 1-click `Експорт CSV` downloads UTF-8 BOM CSV (Excel/Numbers friendly) of completed/scheduled sessions + finances (`Дата,Час,Тип,Клієнти,Статус,Ціна,Оплачено`).

## 4. PWA & GitHub Pages Deploy
- `vite.config.ts`: `base: '/FitTracker/'`, `VitePWA` with `registerType: 'autoUpdate'`, manifest `name: 'trainer.meow'`, `short_name: 'trainer.meow'`, `display: 'standalone'`, theme colors, SVG/PNG icons (`192x192`, `512x512`, `apple-touch-icon`).
- `index.html`: `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `viewport-fit=cover`, inline pre-paint theme script (eliminates flash on BW mode).
- `.github/workflows/deploy.yml`: builds on push to `main` and publishes `dist/` via official GitHub Pages Actions (`actions/configure-pages`, `actions/upload-pages-artifact`, `actions/deploy-pages`).

## 5. Acceptance Criteria
- Invalid JSON import is rejected cleanly with an error message and leaves existing data untouched.
- Production build (`npm run build`) generates `dist/sw.js` and `dist/manifest.webmanifest` cleanly with `/FitTracker/` base paths.
- Unit tests verify backup serialization/validation, CSV escaping, and PIN hashing.
