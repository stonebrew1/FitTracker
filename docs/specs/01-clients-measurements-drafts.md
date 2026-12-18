# Spec 01: Clients, Body Measurements & Workout Drafts

## 1. Client Registry (`FR-CL-01..04`)
- List of client cards styled cleanly like Setform (initials avatar, name, last session / status subtitle, rate badge).
- Live search by name (debounced 200ms) + status filter pills: `Активні`, `На паузі`, `Архів`.
- Floating/prominent `+ Клієнт` CTA opens Client Modal:
  - `Ім'я` (required)
  - `Телефон` (optional)
  - `Нік Telegram` (optional)
  - `Нік Instagram` (optional)
  - `Ціна за тренування, грн` (optional, default 0)
  - `Мета` (optional preset pills, no gender field): `Сідниці й ноги`, `Маса`, `Сила`, `Схуднення`, `Загальний тонус`, `Здоров'я, відновлення`
  - `Статус` (`Активний / На паузі / Архів`)
  - `Нотатки / травми` (optional)
- Archiving preserves all historical sessions, measurements, and financial records.

## 2. Client Profile View
- Header with back button, initials avatar, name, goal pill, edit icon, notes preview.
- Quick actions bar: `Почати тренування`, `Записати в розклад`, `Чернетки`.
- Sub-tabs (inspired by Setform): `Тренування` · `Прогрес` · `Оплати`.
  - **Тренування:** chronological list of client's workout logs + button `+ Внести минуле тренування`.
  - **Прогрес:** sub-toggle `Параметри` / `Вправи` (exercise weight progression list).
  - **Оплати:** client's base rate + list of sessions with price and 1-tap `Оплачено / Не оплачено` toggle.

## 3. Body Measurements (`FR-PM-01..04`)
- Fields per entry:
  - `Дата` (default today)
  - `Вага (кг)` (step `0.1`)
  - `Груди (см)`, `Живіт (см)`, `Талія (см)`, `Бедра (см)`, `Стегно (см)` (step `0.1`)
  - `Нотатки` (optional)
- Chronological list newest → oldest with numeric dates (`DD-MM-YYYY`) and edit/delete actions per entry.
- Automatic delta vs previous measurement AND vs first measurement (e.g., `-1.5 кг`, `-2.0 см`).
- Lightweight inline SVG weight chart shown once >= 2 weight measurements exist.

## 4. Workout Drafts & Templates (`FR-DR-01..05`)
- Accessible inside Client Profile (`Чернетки`) and as reusable templates (`Шаблони`).
- Structured exercise builder: add/remove exercises with `Назва вправи`, `Підходи`, `Повторення`, `Цільова вага (кг)`, `Інструкція`.
- Statuses: `Чернетка` (`draft`), `Готово` (`ready`), `Перенесено` (`applied`).
- `Перенести в тренування`: converts draft exercises into an active workout session for the client (either linked to a selected scheduled session or creating a new session now) and marks draft as `applied`.
- `Зберегти як шаблон`: duplicates a draft with `isTemplate: true, clientId: null` so it can be copied to any client.

## 5. Acceptance Criteria
- Client search + status filtering works accurately without mutating archived history.
- Measurement delta calculation handles missing optional fields cleanly (covered by unit tests).
- Draft conversion copies all planned sets/reps/weights into a live `WorkoutLog` and updates draft status to `applied`.
