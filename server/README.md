# Nemo Finance Backend (`server/`)

Node.js + Express (CommonJS) backend for Nemo AI Personal Finance Companion, wired to the finalized 11-table Supabase PostgreSQL schema.

## Setup
1. Copy `.env.example` to `.env` and fill in your Supabase keys (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
   - **Never** copy `SUPABASE_SERVICE_ROLE_KEY` into `mobile/`.
2. Install dependencies if needed: `npm install`.
3. Start the server: `npm run dev`.
4. Run automated tests: `npm test`.

## Documentation
See `API_DOCS.md` for full Phase 1 & Phase 2 endpoint specs, request payloads, response structures, and auth requirements.
