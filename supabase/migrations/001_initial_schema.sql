-- ============================================================
-- Migration 001: Initial multi-user schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor → New query)
-- ============================================================

-- ── profiles ─────────────────────────────────────────────────
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  username   text unique,
  full_name  text,
  is_admin   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── sessions ─────────────────────────────────────────────────
create table if not exists public.sessions (
  id              text        primary key,
  user_id         uuid        not null references auth.users(id) on delete cascade,
  sport           text        not null default 'gym',
  name            text,
  date            timestamptz not null,
  duration        int         not null default 0,
  completed       boolean     not null default false,
  exercises       jsonb,
  notes           text,
  distance        float,
  distance_unit   text,
  pace            float,
  treadmill       boolean     not null default false,
  score           text,
  opponent        text,
  intensity       int,
  calories_burned int,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ── prs ──────────────────────────────────────────────────────
create table if not exists public.prs (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null references auth.users(id) on delete cascade,
  exercise_name text        not null,
  weight        float       not null,
  reps          int         not null,
  e1rm          float       not null,
  date          timestamptz not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, exercise_name)
);

-- ── body_stats ────────────────────────────────────────────────
create table if not exists public.body_stats (
  id         text        primary key,
  user_id    uuid        not null references auth.users(id) on delete cascade,
  date       timestamptz not null,
  weight     float,
  bodyfat    float,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── settings ─────────────────────────────────────────────────
-- Stored as one JSON row per user (simpler than key-value for single-user fetch)
create table if not exists public.settings (
  user_id    uuid        primary key references auth.users(id) on delete cascade,
  data       jsonb       not null default '{}',
  updated_at timestamptz not null default now()
);

-- ── templates ────────────────────────────────────────────────
create table if not exists public.templates (
  id         text        primary key,
  user_id    uuid        not null references auth.users(id) on delete cascade,
  name       text        not null,
  exercises  jsonb       not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── progress_photos ───────────────────────────────────────────
-- Photos are migrated from IndexedDB; stored as Supabase Storage object paths
create table if not exists public.progress_photos (
  id          text        primary key,
  user_id     uuid        not null references auth.users(id) on delete cascade,
  date        timestamptz not null,
  storage_path text       not null,
  notes       text,
  created_at  timestamptz not null default now()
);

-- ── Indexes for performance ───────────────────────────────────
create index if not exists idx_sessions_user_id  on public.sessions(user_id);
create index if not exists idx_sessions_date      on public.sessions(date desc);
create index if not exists idx_prs_user_id        on public.prs(user_id);
create index if not exists idx_body_stats_user_id on public.body_stats(user_id);
create index if not exists idx_templates_user_id  on public.templates(user_id);
create index if not exists idx_photos_user_id     on public.progress_photos(user_id);

-- ── updated_at trigger function ───────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace trigger trg_sessions_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

create or replace trigger trg_prs_updated_at
  before update on public.prs
  for each row execute function public.set_updated_at();

create or replace trigger trg_body_stats_updated_at
  before update on public.body_stats
  for each row execute function public.set_updated_at();

create or replace trigger trg_settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

create or replace trigger trg_templates_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();

-- ── Auto-create profile row on signup ─────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
