-- Daily calorie intake entries (one row per meal/snack per user per day)
create table if not exists public.calorie_intake (
  id          text        primary key,
  user_id     uuid        not null references auth.users(id) on delete cascade,
  date        date        not null,           -- local date YYYY-MM-DD, no time component
  meal_type   text        not null default 'Other',
  calories    int         not null,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Updated_at trigger (mirrors pattern from sessions table)
create or replace function public.set_calorie_intake_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists calorie_intake_updated_at on public.calorie_intake;
create trigger calorie_intake_updated_at
  before update on public.calorie_intake
  for each row execute function public.set_calorie_intake_updated_at();

-- RLS
alter table public.calorie_intake enable row level security;

drop policy if exists "calorie_intake_select" on public.calorie_intake;
create policy "calorie_intake_select" on public.calorie_intake
  for select using (auth.uid() = user_id);

drop policy if exists "calorie_intake_insert" on public.calorie_intake;
create policy "calorie_intake_insert" on public.calorie_intake
  for insert with check (auth.uid() = user_id);

drop policy if exists "calorie_intake_update" on public.calorie_intake;
create policy "calorie_intake_update" on public.calorie_intake
  for update using (auth.uid() = user_id);

drop policy if exists "calorie_intake_delete" on public.calorie_intake;
create policy "calorie_intake_delete" on public.calorie_intake
  for delete using (auth.uid() = user_id);
