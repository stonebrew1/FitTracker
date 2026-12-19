# Spec 02: Schedule & Day Completion

## 1. Mobile & Desktop Views (`FR-SC-01`, `NFR-03`, `NFR-04`)
- **Mobile (<1024px):**
  - Default **Day View** (Setform-inspired): month/date header with `<` / `>` week navigation + `Сьогодні` shortcut, interactive 7-day strip (`пн .. нд`) with dots showing booked count, vertical list of sessions sorted by `startTime`, floating `+ Записати` CTA.
  - Toggle button `День / Тиждень` switches to a horizontal scrollable 7-day grid (`07:00–22:00`).
- **Desktop (>=1024px):**
  - Full 7-column weekly grid (`Пн–Нд`, rows `workStart..workEnd`, step 60 min or 30 min from Settings) with zero forced horizontal scroll, plus toggle back to focused Day View.
  - Click any empty slot to open Booking Modal pre-filled with that date & time.

## 2. Session Booking: Personal, Split, Trio, Strength (`FR-SC-02`)
- Booking Modal fields (personal trainer workouts are scheduled exclusively in `Мої тренування`, not in the client booking modal):
  - `Тип сесії`: **Персональне (1)** · **Спліт (2)** · **Тріо (3)** · **Силове (групове)**
  - For Personal/Split/Trio: dynamic client selectors matching required count (1, 2, or 3 active/paused clients; prevents selecting the same client twice), arbitrary **start time** picker restricted to **`07:00`–`19:00`** (e.g. `08:15`, `08:30`) with fixed **60-minute** duration (`endTime = startTime + 60m`), and overlap validation preventing double-booking against non-cancelled/non-rescheduled entries on that date.
  - For `Силове`: group workout (optional title defaulting to `Силове тренування`, optional clients), fixed 60-minute duration in `07:00`–`19:00`.
  - `Ціна за сесію (грн)`: automatically pulled from the trainer's fixed per-type rates configured in Settings (`sessionPrices[sessionType]`), editable if needed.
  - `Оплачено` toggle (default `true`).

## 3. Session Statuses & Quick Actions (`FR-SC-03..04`)
- 4 statuses: `Заплановано` (`planned`), `Виконано` (`completed`), `Скасовано` (`cancelled`), `Перенесено` (`rescheduled`).
- 1-tap checkmark on day card toggles `planned` ↔ `completed`.
- Tapping a session opens the Session Action Sheet / Workout Logger (change status, toggle paid, edit/reschedule, open workout journal, delete).
- Color semantics:
  - Pastel: Planned `#F8D7E3`, Completed `#D9F0E1`, Cancelled muted gray + strikethrough, Personal neutral soft slate.
  - BW: inverted / outlined monochrome badges with high contrast.

## 4. Day Completion (`FR-DC-01..04`)
- Top progress card for the active day: `Виконано: X із Y` (counts only client sessions, excluding cancelled & personal) + progress bar + `Завершити день` button.
- Clicking `Завершити день`:
  - If any client sessions remain in `planned` status → opens validation modal: «Залишилось N невідмічених тренувань. Перевести їх у Виконані чи Скасовані?» with 1-tap bulk resolution.
  - Once resolved → saves `DayCompletion` (`isCompleted: true`, `totalSessions`, `totalIncome` from completed & paid sessions), shows summary modal («День закрито! Клієнтів: N, Дохід: X грн»), and locks that date against accidental edits (with explicit `Розблокувати день` button if edits are needed).

## 5. Acceptance Criteria
- Split/Trio enforces exact participant count (2/3) with auto-calculated editable shared price.
- Completing a day with unclosed sessions blocks silent close and offers bulk mark Completed/Cancelled.
- Closed days display a completed badge and lock edits until explicitly unlocked.
