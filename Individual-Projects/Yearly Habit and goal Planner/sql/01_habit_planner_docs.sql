-- Habit planner: one dedicated table, safe to add to a Supabase project that other apps already use.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run. It touches nothing else.
-- Re-running is harmless.
create table if not exists public.habit_planner_docs (
  user_id    uuid primary key references auth.users on delete cascade,
  data       jsonb not null,
  version    integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.habit_planner_docs enable row level security;
drop policy if exists "own row select" on public.habit_planner_docs;
create policy "own row select" on public.habit_planner_docs for select using (user_id = auth.uid());
drop policy if exists "own row insert" on public.habit_planner_docs;
create policy "own row insert" on public.habit_planner_docs for insert with check (user_id = auth.uid());
drop policy if exists "own row update" on public.habit_planner_docs;
create policy "own row update" on public.habit_planner_docs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own row delete" on public.habit_planner_docs;
create policy "own row delete" on public.habit_planner_docs for delete using (user_id = auth.uid());

-- Only signed-in users may touch it; the public (anon) key alone can read or write nothing.
revoke all on public.habit_planner_docs from anon;
grant select, insert, update, delete on public.habit_planner_docs to authenticated;
