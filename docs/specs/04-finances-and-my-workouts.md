# Spec 04: Finances & Isolated "My Workouts"

## 1. Finances & Statistics (`FR-FN-01..04`)
- Period tabs: `День` · `Тиждень` · `Місяць` · `Період` (Monobank-style custom date range `Від — До` with quick presets: 7 days, this month, last month, 3 months) + `<` / `>` navigation.
- Strictly excludes `ownerType === 'self'` sessions and `cancelled` / `rescheduled` sessions from revenue.
- **KPI Cards (`FR-FN-02`):**
  - `Отримано (фактичний дохід)`: sum of `price` where `status === 'completed' && isPaid === true`
  - `Заплановано (потенційно)`: sum of `price` where `status === 'completed' || status === 'planned'`
  - `Проведено тренувань` (completed count)
- **Bar Chart (`FR-FN-04`):**
  - Clean visual bar chart: in `Тиждень` / `День` — revenue per day (`пн..нд`); in `Місяць` — last 6 months; in `Період` — daily (for ranges <= 14 days) or monthly breakdown across the selected range.
- **Session Type Breakdown:**
  - Counts & income per session type for the active period: `Персональне`, `Спліт`, `Тріо`, `Силове`.
- **Client Revenue Breakdown:**
  - `Дохід по клієнтах`: ranked horizontal bars of revenue per client / Split-Trio group in the selected period without double-counting total revenue.

## 2. Isolated "My Workouts" (`FR-MT-01..04`)
- Dedicated 4th navigation tab `Мої` (`ownerType === 'self'`, `clientId === null`).
- **Strict isolation:** never included in client lists, client counts, day income, or finance KPIs.
- **Features:**
  - Quick `+ Нове тренування` (start immediately or plan a personal slot in the schedule with focus label like `Ноги`, `Спина`, `Fullbody`).
  - Reuses the exact Workout Logger component (exercises, sets, weights, reps, comments, previous weight hint for `self`, `+1 підхід`, autosave).
  - **Personal Analytics (`FR-MT-04`):**
    - Monthly workout frequency counter (`Цього місяця: N`) and total logged sessions.
  - Sub-tabs: `Щоденник`, `Заміри` (isolated personal body measurements: weight + chest/belly/waist/hips/thigh + deltas + weight chart + edit/delete), and `Заплановані тренування`.

## 3. Acceptance Criteria
- Adding/editing/deleting `self` workouts changes financial totals by exactly `0`.
- Debtors filter lists every completed unpaid client session and updates KPIs immediately on 1-tap mark paid.
- Unit tests verify Actual, Potential, Debt, Average Check, and PR calculations.
