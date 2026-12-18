# Spec 04: Finances & Isolated "My Workouts"

## 1. Finances & Statistics (`FR-FN-01..04`)
- Period tabs: `День` · `Тиждень` · `Місяць` + `<` / `>` date/month navigation.
- Strictly excludes `ownerType === 'self'` sessions and `cancelled` / `rescheduled` sessions from revenue.
- **KPI Cards (`FR-FN-02`):**
  - `Фактичний дохід`: sum of `price` where `status === 'completed' && isPaid === true`
  - `Потенційний дохід`: sum of `price` where `status === 'completed' || status === 'planned'`
  - `До сплати (борг)`: sum of `price` where `status === 'completed' && isPaid === false`
  - `Тренувань` (completed count) & `Середній чек` (`actualIncome / paidCompletedCount`)
- **Bar Chart (`FR-FN-04`):**
  - Clean visual bar chart: in `Тиждень` — revenue per day (Пн–Нд); in `Місяць` — revenue per week (Т1–Т5) or last 6 months toggle (inspired by Setform's `За пів року` chart).
- **Debtors & Client Revenue List (`FR-FN-03`):**
  - Filter pill: `Боржники` (clients with completed unpaid sessions) with 1-tap `Позначити оплаченим` directly on each unpaid session.
  - `Хто скільки приніс`: ranked horizontal bars of paid revenue per client in the selected period (for Split/Trio, attributed cleanly as the group label or split breakdown without double-counting total revenue).

## 2. Isolated "My Workouts" (`FR-MT-01..04`)
- Dedicated 4th navigation tab `Мої` (`ownerType === 'self'`, `clientId === null`).
- **Strict isolation:** never included in client lists, client counts, day income, or finance KPIs.
- **Features:**
  - Quick `+ Нове тренування` (start immediately or plan a personal slot in the schedule with focus label like `Ноги`, `Спина`, `Fullbody`).
  - Reuses the exact Workout Logger component (exercises, sets, weights, reps, comments, previous weight hint for `self`, `+1 підхід`, autosave).
  - **Personal Analytics (`FR-MT-04`):**
    - Monthly workout frequency counter (`Тренувань цього місяця: N`).
    - Personal Records (PRs) table automatically computed from max working weight per exercise across all `self` logs.

## 3. Acceptance Criteria
- Adding/editing/deleting `self` workouts changes financial totals by exactly `0`.
- Debtors filter lists every completed unpaid client session and updates KPIs immediately on 1-tap mark paid.
- Unit tests verify Actual, Potential, Debt, Average Check, and PR calculations.
