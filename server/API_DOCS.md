# Nemo Backend API Documentation (Phase 1 & Phase 2)

Base URL: `http://localhost:5000/api`  
Response envelope:
- Success: `{ "ok": true, "data": ... }`
- Error: `{ "ok": false, "error": { "code": "...", "message": "...", "details": ... } }`

Protected endpoints require header:
`Authorization: Bearer <supabase_access_token>`

---

## Health (Public)
- **GET `/api/health`** — Service uptime and env configuration flags (no secrets exposed).
- **GET `/api/health/db`** — Verifies PostgREST -> PostgreSQL reachability and confirms `anon` is denied on `public.profiles` (`42501`).

## Authentication
- **POST `/api/auth/signup`** *(Public)*
  - Body: `{ email, password (min 8 chars), full_name? }`
  - `201`: `{ user, session, email_confirmation_required }`
  - Errors: `400 VALIDATION_ERROR`, `409 EMAIL_EXISTS`
- **POST `/api/auth/login`** *(Public)*
  - Body: `{ email, password }`
  - `200`: `{ user, session }`
  - Errors: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`, `403 EMAIL_NOT_CONFIRMED`
- **POST `/api/auth/logout`** *(Auth Required)*
  - `200`: `{ logged_out: true, scope: "local" }`
  - Clears the local session (`scope: 'local'`); does not claim global server-side revocation of already-issued JWTs across other devices.
- **GET `/api/auth/me`** *(Auth Required)*
  - `200`: `{ user, profile }`

## Profile *(Auth Required)*
- **GET `/api/profile`** — Returns authenticated user's profile row.
- **PATCH `/api/profile`**
  - Allowed body fields: `full_name`, `age_range`, `employment_status`, `occupation`, `currency` (3–5 chars), `financial_goals` (`string[]`), `financial_challenges` (`string[]`), `notification_prefs` (`{ budget_reminders?, savings_reminders?, spending_alerts?, monthly_summary? }`).
  - System/identity fields (`id`, `user_id`, `onboarding_completed`, `created_at`, `updated_at`) are ignored/rejected.

## Income Sources *(Auth Required — `public.income_sources`)*
- **GET `/api/income`** — Lists all income sources for the user.
- **POST `/api/income`**
  - Body: `{ source_name, category?, amount (>=0), frequency?, is_primary?, is_estimate? }`
  - Categories: `salary`, `business`, `freelance`, `investments`, `allowance`, `other`
  - Frequencies: `monthly`, `biweekly`, `weekly`, `annual`, `one_time`
  - Enforces one `is_primary = true` row per user via `idx_income_sources_one_primary` and a compensating rollback if the insert/update fails (note: not DB-atomic under concurrent requests without an RPC).
- **PATCH `/api/income/:id`** — Updates own income source (`id` must be valid UUID).
- **DELETE `/api/income/:id`** — Deletes own income source (`404` if missing or owned by another user).

## Expense Estimates *(Auth Required — `public.expense_estimates`)*
> Onboarding monthly baseline estimates ONLY (separate from actual `transactions`).
- **GET `/api/expenses/estimates`** — Lists user's expense estimates.
- **POST `/api/expenses/estimates`**
  - Body: `{ category, monthly_amount (>=0) }`
  - Categories: `housing`, `groceries`, `transportation`, `utilities`, `shopping`, `entertainment`, `subscriptions`, `healthcare`, `other`
  - `409 DUPLICATE_EXPENSE_ESTIMATE_CATEGORY` if category already exists for user.
- **PATCH `/api/expenses/estimates/:id`** — Updates `category` and/or `monthly_amount`.
- **DELETE `/api/expenses/estimates/:id`** — Deletes own expense estimate.

## Financial Snapshot *(Auth Required — `public.financial_snapshots`)*
> Point-in-time balances (kept separate from monthly outflows and actual transactions).
- **GET `/api/financial-snapshot`** — Returns user's snapshot.
- **POST `/api/financial-snapshot`** — Creates snapshot (`409 SNAPSHOT_EXISTS` if already created by signup trigger).
  - Body: `{ current_savings_balance? (>=0), total_outstanding_debt? (>=0), is_savings_estimate?, is_debt_estimate? }`
- **PATCH `/api/financial-snapshot`** — Updates at least one snapshot field.

## Recurring Commitments *(Auth Required — `public.recurring_commitments`)*
> Recurring monthly outflows (separate from `expense_estimates` and `financial_snapshots`).
- **GET `/api/commitments`** — Lists user's commitments.
- **POST `/api/commitments`**
  - Body: `{ commitment_type, label?, amount (>=0), frequency?, is_estimate? }`
  - Types: `debt_repayment`, `other_commitment`
  - Frequencies: `monthly`, `biweekly`, `weekly`, `annual`
- **PATCH `/api/commitments/:id`** — Updates own commitment.
- **DELETE `/api/commitments/:id`** — Deletes own commitment.

## Onboarding Progress *(Auth Required — `public.profiles`)*
- **GET `/api/onboarding/progress`** — Returns `{ onboarding_sections_done, onboarding_completed, updated_at }`.
- **PATCH `/api/onboarding/progress`**
  - Body: `{ onboarding_sections_done?, onboarding_completed? }`
  - Allowed section keys: `personal`, `income`, `expenses`, `commitments`, `goals`, `statement`.
  - Merges partial section updates; never marks `onboarding_completed = true` automatically.

## Voice Transcription *(Auth Required)*
- **POST `/api/voice/transcribe`** — Accepts one multipart audio file in the `file` field (`m4a`, `mp3`, `wav`, or `webm`, up to 25 MB).
- Uses the server-only `GROQ_API_KEY` and Groq `whisper-large-v3-turbo`; returns `{ text }` in the standard success response envelope.
- Returns a clear configuration error when `GROQ_API_KEY` is missing and a rate-limit response when Groq returns HTTP 429.

---

## Transactions *(Auth Required — `public.transactions`)*
> Actual verified ledger entries ONLY (strictly separate from `expense_estimates`).
- **GET `/api/transactions`** — Lists user's transactions ordered by `transaction_date DESC, created_at DESC, id DESC` with pagination meta (`limit`, `offset`, `total`).
  - Query filters: `type` (`income` | `expense`), `category`, `source` (`manual` | `bank_statement`), `month_year` (`YYYY-MM`), `start_date` (`YYYY-MM-DD`), `end_date` (`YYYY-MM-DD`), `limit` (1–200, default 50), `offset` (>=0).
- **GET `/api/transactions/:id`** — Returns a single owned transaction (`404` if missing or another user's).
- **POST `/api/transactions`** — Creates a manual transaction (`source` defaults to `'manual'` via DB). Rejects `source !== 'manual'`, `is_estimate: true`, `statement_id`, and `statement_row_index`.
  - Body: `{ type, amount (>0), category, description?, transaction_date? (YYYY-MM-DD) }`
- **PUT / PATCH `/api/transactions/:id`**
  - **Manual transactions (`source = 'manual'`):** Allows editing `type`, `amount`, `category`, `description`, and `transaction_date`.
  - **Bank statement transactions (`source = 'bank_statement'`):** Allows editing **only** `category` and `description`. Attempting to modify `type`, `amount`, or `transaction_date` returns `403 FORBIDDEN_STATEMENT_TRANSACTION_FIELD`.
  - Provenance fields (`source`, `statement_id`, `statement_row_index`) cannot be modified on any transaction (`403 FORBIDDEN_PROVENANCE_FIELDS`).
  - Validates combined `(type, category)` against the existing row.
- **DELETE `/api/transactions/:id`** — Deletes own transaction (`404` if missing or another user's).

## Budgets *(Auth Required — `public.budgets`)*
- **GET `/api/budgets`** — Lists user's budgets. Optional filters: `month_year` (`YYYY-MM`), `category`.
- **POST `/api/budgets`** — Creates overall or per-category monthly budget (`409 DUPLICATE_BUDGET` on duplicate `(user_id, month_year, category)`). `overall` and category budgets coexist per `month_year` and must not be summed together during future dashboard calculations.
  - Body: `{ month_year (YYYY-MM), category? ('overall' | 9 expense categories), limit_amount (>=0) }`
- **PUT / PATCH `/api/budgets/:id`** — Updates `month_year`, `category`, and/or `limit_amount`.
- **DELETE `/api/budgets/:id`** — Deletes own budget.

## Savings Goals *(Auth Required — `public.savings_goals`)*
- **GET `/api/goals`** — Lists user's savings goals. Optional filter: `status` (`active` | `completed`).
- **POST `/api/goals`** — Creates a savings goal.
  - Body: `{ title, target_amount (>0), current_amount? (>=0), target_date? (YYYY-MM-DD | null), status? ('active' | 'completed') }`
- **PUT / PATCH `/api/goals/:id`** — Updates goal fields and enforces strict status consistency: `status` is `'completed'` iff `current_amount >= target_amount`, otherwise `'active'`. Explicitly supplying a contradictory `status` returns `400 INVALID_GOAL_STATUS_TRANSITION`.
- **DELETE `/api/goals/:id`** — Deletes own savings goal.

---

## Dashboard & Deterministic Finance Calculator *(Auth Required)*
> All calculations run deterministically in Node.js (`financeCalculatorService.js`) using signed `BigInt` minor units. Actuals, estimates, and recurring commitments remain strictly separated; `recurring_commitments` are never subtracted automatically and `available_balance` is not returned.

- **GET `/api/dashboard`** — Full dashboard aggregation (`?month_year=YYYY-MM`, defaults to current UTC month). Returns `snapshot` (`savings_basis`, `debt_basis`), `monthly_income`, `monthly_expenses` (`by_category` with null-safe `variance_vs_estimate` and `share_of_actual_percent`), `recurring_commitments`, `derived_metrics`, `budgets`, `savings_goals`, `recent_transactions` (top 5), and `data_gaps`.
- **GET `/api/dashboard/summary`** — Monthly income, expenses, commitments, derived cash flow metrics, and `provenance_breakdown` (`manual_count`, `bank_statement_count`).
- **GET `/api/dashboard/budgets`** — `overall` and per-category budget utilization without double-counting (`category_budget_total_allocated` excludes `overall`).
- **GET `/api/dashboard/goals`** — Savings goal progress and totals (`?status=active|completed`).
- **GET `/api/dashboard/commitments`** — Normalized monthly obligations (`subtracted_from_cash_flow: false`) alongside `outstanding_debt_context` reference balance.
- **GET `/api/dashboard/trends`** — Actual ledger transactions only (`?month_year=YYYY-MM&months=1..12`, default `6`). Separately labels `window_averages` (includes zero-activity months) and `active_month_averages` (excludes zero-activity months).

## Phase 5: Nemo Chat *(Auth Required)*
All routes require a valid Bearer token. They return the standard response envelope. `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` must both be configured; otherwise the feature returns `503 FEATURE_NOT_CONFIGURED`. `GEMINI_MODEL` is optional and defaults to `gemini-4-hydrogen`.

- **GET `/api/chat/conversations`** — Returns the user's conversation array.
- **GET `/api/chat/conversations/:id`** — Returns `{ conversation, messages }`.
- **POST `/api/chat/messages`** — Body: `{ message, conversation_id? }`. Creates a conversation when `conversation_id` is omitted. Returns `{ conversation, user_message, assistant_message, provider, verified_context_month, data_gaps }`.
- **DELETE `/api/chat/conversations/:id`** — Deletes the user's conversation and its messages.

Nemo's response is generated from the existing dashboard aggregation and is instructed to distinguish estimates, actuals, and missing data. Messages and conversations are scoped to the verified user ID.

## Phase 5: Bank Statements *(Auth Required)*
Both `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` must be configured; otherwise the feature returns `503 FEATURE_NOT_CONFIGURED`. `GEMINI_MODEL` is optional and defaults to `gemini-4-hydrogen`. PDF uploads are memory-only, limited to 5 MiB, and parsed/extracted into reviewable draft rows. The uploaded PDF itself is not persisted.

- **GET `/api/statements?status=...`** — Returns `{ items }`; status is optional.
- **POST `/api/statements`** — Multipart form field `file` containing a PDF. Returns `{ statement }`.
- **GET `/api/statements/:id`** — Returns `{ statement, draft_transactions }`.
- **PATCH `/api/statements/:id/review`** — JSON array of reviewed draft rows. Returns `{ statement, draft_transactions }`.
- **POST `/api/statements/:id/confirm`** — Optionally accepts `{ "reviewed_rows": [...] }`; when omitted, confirms the current stored draft rows. Calls `confirm_bank_statement`; ledger insertion is delegated to that RPC.
- **DELETE `/api/statements/:id`** — Marks an unconfirmed statement as discarded; confirmed statements cannot be discarded.

The database schema and RPC parameter names must match the Phase 5 service assumptions: `conversations` (`id`, `user_id`, `title`, timestamps), `messages` (`id`, `user_id`, `conversation_id`, `role`, `content`, `created_at`), and `bank_statements` (`id`, `user_id`, `file_name`, `file_size_bytes`, `file_sha256`, `status`, `error_message`, `extracted_summary` JSONB object, `created_at`, `expires_at`, `draft_transactions` JSONB array); `confirm_bank_statement` accepts `p_statement_id`, `p_user_id`, and `p_reviewed_rows`. Verify these names, foreign keys, grants/RLS, and RPC signature in Supabase before enabling the features.

The current client chat and statement API helper modules still return `FEATURE_NOT_AVAILABLE`; they do not yet define or call these HTTP routes.
