-- ============================================================
-- Migration 002: Row Level Security policies
-- Run AFTER 001_initial_schema.sql
-- ============================================================

-- ── profiles ─────────────────────────────────────────────────
alter table public.profiles enable row level security;

create policy "profiles: select own"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles: insert own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles: update own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles: delete own"
  on public.profiles for delete
  using (auth.uid() = id);

-- ── sessions ─────────────────────────────────────────────────
alter table public.sessions enable row level security;

create policy "sessions: select own"
  on public.sessions for select
  using (auth.uid() = user_id);

create policy "sessions: insert own"
  on public.sessions for insert
  with check (auth.uid() = user_id);

create policy "sessions: update own"
  on public.sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "sessions: delete own"
  on public.sessions for delete
  using (auth.uid() = user_id);

-- ── prs ──────────────────────────────────────────────────────
alter table public.prs enable row level security;

create policy "prs: select own"
  on public.prs for select
  using (auth.uid() = user_id);

create policy "prs: insert own"
  on public.prs for insert
  with check (auth.uid() = user_id);

create policy "prs: update own"
  on public.prs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "prs: delete own"
  on public.prs for delete
  using (auth.uid() = user_id);

-- ── body_stats ────────────────────────────────────────────────
alter table public.body_stats enable row level security;

create policy "body_stats: select own"
  on public.body_stats for select
  using (auth.uid() = user_id);

create policy "body_stats: insert own"
  on public.body_stats for insert
  with check (auth.uid() = user_id);

create policy "body_stats: update own"
  on public.body_stats for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "body_stats: delete own"
  on public.body_stats for delete
  using (auth.uid() = user_id);

-- ── settings ─────────────────────────────────────────────────
alter table public.settings enable row level security;

create policy "settings: select own"
  on public.settings for select
  using (auth.uid() = user_id);

create policy "settings: insert own"
  on public.settings for insert
  with check (auth.uid() = user_id);

create policy "settings: update own"
  on public.settings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "settings: delete own"
  on public.settings for delete
  using (auth.uid() = user_id);

-- ── templates ────────────────────────────────────────────────
alter table public.templates enable row level security;

create policy "templates: select own"
  on public.templates for select
  using (auth.uid() = user_id);

create policy "templates: insert own"
  on public.templates for insert
  with check (auth.uid() = user_id);

create policy "templates: update own"
  on public.templates for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "templates: delete own"
  on public.templates for delete
  using (auth.uid() = user_id);

-- ── progress_photos ───────────────────────────────────────────
alter table public.progress_photos enable row level security;

create policy "progress_photos: select own"
  on public.progress_photos for select
  using (auth.uid() = user_id);

create policy "progress_photos: insert own"
  on public.progress_photos for insert
  with check (auth.uid() = user_id);

create policy "progress_photos: update own"
  on public.progress_photos for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "progress_photos: delete own"
  on public.progress_photos for delete
  using (auth.uid() = user_id);
