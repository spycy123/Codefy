-- Jalankan skrip ini di SQL Editor proyek Supabase gratis kamu
-- untuk mengaktifkan fitur Login + Cloud Save di Codefy.

create table if not exists public.codefy_projects (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_codefy_projects_user_updated
  on public.codefy_projects (user_id, updated_at desc);

alter table public.codefy_projects enable row level security;

create policy "Users can view own projects"
  on public.codefy_projects for select
  using (auth.uid() = user_id);

create policy "Users can insert own projects"
  on public.codefy_projects for insert
  with check (auth.uid() = user_id);

create policy "Users can update own projects"
  on public.codefy_projects for update
  using (auth.uid() = user_id);

create policy "Users can delete own projects"
  on public.codefy_projects for delete
  using (auth.uid() = user_id);
