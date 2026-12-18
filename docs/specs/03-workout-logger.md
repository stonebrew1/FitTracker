# Spec 03: Active Workout Logger & Smart Weight Hints

## 1. Opening a Session (`FR-WL-01`)
- Accessible from a scheduled session (`Почати тренування` / tap card), from Client Profile (`Почати тренування` or `+ Внести минуле тренування`), or from `Мої тренування`.
- **Split / Trio support:** when the session has 2 or 3 clients, render a prominent participant switcher bar at the top (`[Аліна] [Анна] [Олена]`). Each client has their own `WorkoutLog` linked to the same `scheduleEntryId`.

## 2. Exercise Catalog & Set Entry (`FR-WL-01..03`, `NFR-05`, `NFR-06`)
- Exercises are managed centrally in **Довідник вправ** (accessible from the Settings gear icon in the header and via a quick shortcut in the workout logger), with fields: `Назва`, `Група м'язів` (optional), and `Інформація` (target muscles & proper technique, optional).
- Inside an active workout (and in Drafts), adding an exercise uses a mobile-first **searchable dropdown** populated from `exerciseCatalog` so exercises can be filtered quickly by name or muscle group while keeping names consistent across sessions.
- If a catalog exercise has `Інформація`, an info button (`ⓘ`) on the exercise card lets the trainer view target muscles & technique right during the workout.
- **Smart previous-weight hint (`FR-WL-02`):** immediately under the dropdown when selecting an exercise and under each exercise header, query the most recent prior `WorkoutLog` for the same client (or `self`) containing that exercise (case-insensitive match) and display:
  `Минулого разу (ДД-ММ-РРРР): 60 кг × 10 повт.` (top set from previous session).
- **1-tap `+1 підхід` (`FR-WL-03`, `NFR-05`):**
  - If the exercise already has sets today → clones the previous set's `weight` and `reps`.
  - If it's the first set today and a previous-session hint exists → pre-fills from the previous session's weight & reps.
- Set row fields: set index (`#1`), `Вага (кг)` numeric input, `Повт.` numeric input, optional `Коментар` (`легко`, `RPE 9`), delete set button.
- **Apply Draft button:** `Із чернетки` pulls any `draft`/`ready` workout draft for that client directly into the log and marks the draft as `applied`.
- **Autosave (`NFR-06`):** debounced (400ms) automatic persistence to IndexedDB on every edit, updating the header `Збережено` indicator.

## 3. Exercise Progression History (`FR-WL-04`)
- Tapping an exercise title (or picking an exercise in Client Profile → `Прогрес` → `Вправи`) opens a modal showing all historical dates, sets, max working weight, and an inline SVG line chart once >= 2 sessions exist.

## 4. Acceptance Criteria
- Previous weight lookup returns the most recent strictly-earlier session for the exact client (`clientId`) or `self`, never leaking weights between clients.
- `+1 підхід` adds a pre-filled set in 1 tap.
- Split/Trio sessions preserve completely independent logs per participant.
