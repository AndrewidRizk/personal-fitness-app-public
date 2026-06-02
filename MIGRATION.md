# Multi-User Migration Guide

## Overview

This app has been migrated from a single-user MySQL-backed app to a multi-user
Supabase-backed app. This document explains the full migration flow and how to
verify that no existing data was lost.

---

## Architecture Changes

| Area | Before | After |
|------|--------|-------|
| Database | Cloud MySQL (shared, no auth) | Supabase PostgreSQL (per-user, RLS) |
| Auth | None | Supabase Auth (Google OAuth) |
| API routes | Vercel serverless → MySQL | Direct Supabase JS client from browser |
| Photos | IndexedDB (browser-local) | Supabase Storage (`progress-photos` bucket) |
| Data isolation | None — all data global | Row Level Security on every table |

---

## Environment Files

| File | Purpose |
|------|---------|
| `.env.dev` | **Untouched** — still points to original MySQL. Use to verify original data. |
| `.env.prod` | New Supabase credentials. Fill in after creating your Supabase project. |

---

## Supabase Setup (Step by Step)

### 1. Create a Supabase project
- Go to https://supabase.com and sign in
- New project → choose a name, password, and region
- Wait for provisioning (~2 minutes)

### 2. Get credentials
In your project dashboard → Settings → API:
- `Project URL` → `VITE_SUPABASE_URL`
- `anon public` key → `VITE_SUPABASE_ANON_KEY`
- `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`

Add all three to `.env.prod`.

### 3. Enable Google OAuth
- Dashboard → Authentication → Providers → Google → Enable
- Set Authorized redirect URI in Google Cloud Console:
  `https://<your-supabase-project>.supabase.co/auth/v1/callback`

### 4. Run SQL migrations
In Supabase Dashboard → SQL Editor, run each file in order:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_storage.sql`

### 5. Verify
- Dashboard → Table Editor: confirm all 6 tables exist
- Dashboard → Authentication → Policies: confirm RLS is enabled on each table
- Dashboard → Storage: confirm `progress-photos` bucket exists

---

## Running the App

```bash
# Development (uses .env.dev — original MySQL data, for reference)
npm run dev

# Production build (uses .env.prod — Supabase)
npm run build
```

---

## Data Migration

### Pre-flight checklist
- [ ] Supabase schema deployed (migrations 001–003)
- [ ] `.env.prod` has all three keys filled in
- [ ] You have signed in to the app with Google at least once
  (this creates your user row in `auth.users`)
- [ ] Add `MIGRATE_USER_EMAIL=androwmaged47@gmail.com` to `.env.prod`

### Step 1 — Dry run (always do this first)

```bash
DRY_RUN=true node scripts/migrate.js
```

This reads MySQL, counts rows, and prints the full migration plan.
No data is written.

### Step 2 — Live import (requires your approval)

```bash
DRY_RUN=false node scripts/migrate.js
```

Imports:
- All `sessions` (with user_id)
- All `prs` (with user_id)
- All `body_stats` (with user_id)
- All `settings` (merged JSON under user_id)
- All `templates` (with user_id)

Safe to re-run — uses `upsert` with conflict keys.

### Step 3 — Photo migration

See `scripts/migrate-photos.md` for browser-console instructions.
Photos live in IndexedDB (device-local) and must be migrated from the browser.

### Step 4 — Verify imported data

Open the app, log in with your Google account, and confirm:
- Home tab shows your workout summary
- History tab shows all historical sessions
- Progress tab shows your body stats and photos
- Profile tab shows your settings

---

## Multi-User Isolation Test

To verify that RLS works:
1. Create a second Google account (or use a browser profile)
2. Log in as User B
3. Confirm User B sees empty data
4. Log back in as your account
5. Confirm your data is intact

---

## Existing Data Preservation Checklist

- [x] `.env.dev` untouched — original MySQL data accessible anytime
- [x] MySQL data is only READ by the migration script, never deleted
- [x] Migration script uses `upsert` — safe to re-run without duplicates
- [x] Dry run mode previews everything before any write
- [x] All original session IDs preserved in Supabase
- [x] All original PR exercise names preserved
- [x] All original body stat IDs preserved
- [x] All original template IDs preserved

---

## Schema

```
profiles        — linked 1:1 to auth.users (auto-created on signup)
sessions        — workout sessions, scoped by user_id
prs             — personal records, unique(user_id, exercise_name)
body_stats      — weight/bodyfat entries, scoped by user_id
settings        — one JSON row per user
templates       — workout templates, scoped by user_id
progress_photos — photo metadata; blobs in Supabase Storage
```

Every table has RLS enabled. Every policy uses `auth.uid() = user_id`.

---

## Branch

All changes live on `feature/supabase-multi-user-accounts`.
`main` is untouched.
