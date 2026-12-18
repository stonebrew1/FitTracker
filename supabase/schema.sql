-- Run this once in Supabase Dashboard -> SQL Editor -> New query -> Run

create table if not exists public.trainer_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.trainer_snapshots enable row level security;

drop policy if exists "Users can manage own snapshot" on public.trainer_snapshots;
create policy "Users can manage own snapshot"
  on public.trainer_snapshots
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
