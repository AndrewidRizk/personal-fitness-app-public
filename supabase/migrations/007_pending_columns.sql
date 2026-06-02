-- Run this in Supabase SQL Editor to add all columns added since the initial schema.
-- All statements use "if not exists" so it's safe to run multiple times.

-- sessions: icon tags per session
alter table public.sessions
  add column if not exists icons jsonb;

-- sessions: step count for walking sessions
alter table public.sessions
  add column if not exists steps int;

-- templates: icon tags per template
alter table public.templates
  add column if not exists icons jsonb;
