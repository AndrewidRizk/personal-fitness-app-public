alter table public.sessions
add column if not exists icons jsonb;
