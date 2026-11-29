-- BUGS Within: run this whole file once in the Supabase SQL editor.

-- ---------------------------------------------------------------- tables
create table if not exists public.game_config (
  id           int primary key default 1 check (id = 1),
  round_status text not null default 'WAITING'
               check (round_status in ('WAITING', 'ACTIVE', 'ENDED')),
  ends_at      timestamptz
);

insert into public.game_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.team_progress (
  team_code       text primary key check (team_code ~ '^[0-9]{4}$'),
  team_id         uuid not null default gen_random_uuid() unique,
  team_name       text not null check (char_length(team_name) between 2 and 24),
  unlocked_cards  text[] not null default '{}',
  unlocked_hints  jsonb not null default '{}'::jsonb,
  hints_used      int not null default 0,
  penalty_seconds int not null default 0,
  started_at      timestamptz,
  finished_at     timestamptz,
  created_at      timestamptz not null default now()
);

-- Public mirror used by the projector scoreboard. It has no team_code, so
-- the browser can read it with the anon key without exposing anyone's login.
create table if not exists public.public_scores (
  team_id         uuid primary key,
  team_name       text not null,
  solved_cards    text[] not null default '{}',
  hints_used      int not null default 0,
  penalty_seconds int not null default 0,
  started_at      timestamptz,
  finished_at     timestamptz
);

create or replace function public.sync_public_scores()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'DELETE') then
    delete from public.public_scores where team_id = old.team_id;
    return old;
  end if;

  insert into public.public_scores
    (team_id, team_name, solved_cards, hints_used, penalty_seconds, started_at, finished_at)
  values
    (new.team_id, new.team_name, new.unlocked_cards, new.hints_used,
     new.penalty_seconds, new.started_at, new.finished_at)
  on conflict (team_id) do update set
    team_name       = excluded.team_name,
    solved_cards    = excluded.solved_cards,
    hints_used      = excluded.hints_used,
    penalty_seconds = excluded.penalty_seconds,
    started_at      = excluded.started_at,
    finished_at     = excluded.finished_at;
  return new;
end;
$$;

drop trigger if exists trg_sync_public_scores on public.team_progress;
create trigger trg_sync_public_scores
  after insert or update or delete on public.team_progress
  for each row execute function public.sync_public_scores();

-- ---------------------------------------------------------------- security
alter table public.game_config   enable row level security;
alter table public.team_progress enable row level security;
alter table public.public_scores enable row level security;

drop policy if exists "anyone reads config" on public.game_config;
create policy "anyone reads config" on public.game_config
  for select to anon, authenticated using (true);

drop policy if exists "anyone reads scores" on public.public_scores;
create policy "anyone reads scores" on public.public_scores
  for select to anon, authenticated using (true);

-- team_progress gets no policy at all: only the server (service role) can
-- touch it, so team codes, hints and unlocked cards never reach the browser.
revoke all on public.team_progress from anon, authenticated;

-- ---------------------------------------------------------------- atomic ops
-- These run server-side only, so two quick clicks can never double-charge a hint.
create or replace function public.unlock_hint(p_code text, p_card text, p_tier int)
returns setof public.team_progress
language sql
security definer
set search_path = public
as $$
  update public.team_progress
     set unlocked_hints  = jsonb_set(unlocked_hints, array[p_card], to_jsonb(p_tier), true),
         hints_used      = hints_used + 1,
         penalty_seconds = penalty_seconds + 60
   where team_code = p_code
     and finished_at is null
     and p_tier between 1 and 2
     and not (p_card = any (unlocked_cards))
     and coalesce((unlocked_hints ->> p_card)::int, 0) = p_tier - 1
  returning *;
$$;

create or replace function public.unlock_card(p_code text, p_card text)
returns setof public.team_progress
language sql
security definer
set search_path = public
as $$
  update public.team_progress
     set unlocked_cards = array_append(unlocked_cards, p_card)
   where team_code = p_code
     and finished_at is null
     and not (p_card = any (unlocked_cards))
  returning *;
$$;

create or replace function public.finish_team(p_code text)
returns setof public.team_progress
language sql
security definer
set search_path = public
as $$
  update public.team_progress
     set finished_at = now()
   where team_code = p_code
     and finished_at is null
     and cardinality(unlocked_cards) = 9
  returning *;
$$;

revoke all on function public.unlock_hint(text, text, int) from public, anon, authenticated;
revoke all on function public.unlock_card(text, text)      from public, anon, authenticated;
revoke all on function public.finish_team(text)            from public, anon, authenticated;
grant execute on function public.unlock_hint(text, text, int) to service_role;
grant execute on function public.unlock_card(text, text)      to service_role;
grant execute on function public.finish_team(text)            to service_role;

-- ---------------------------------------------------------------- realtime
do $$
begin
  begin alter publication supabase_realtime add table public.game_config;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.team_progress; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.public_scores; exception when duplicate_object then null; end;
end
$$;
