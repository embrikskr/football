-- Online league. All writes go through the "game" edge function with the
-- service role; players and visitors can only read.

create table public.leagues (
  id text primary key,
  mode text not null check (mode in ('normal', 'test')),
  division int not null check (division between 1 and 5),
  season int not null default 1,
  doc jsonb not null,
  kickoffs bigint[] not null,
  version int not null default 0,
  finished boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  league_id text not null references public.leagues (id) on delete cascade,
  club_id text not null,
  created_at timestamptz not null default now()
);
create index memberships_league_idx on public.memberships (league_id);

create table public.matches (
  id text primary key,
  league_id text not null references public.leagues (id) on delete cascade,
  season int not null,
  round int not null,
  home text not null,
  away text not null,
  kickoff_at bigint not null,
  input jsonb not null,
  ai jsonb not null default '{}'::jsonb,
  done boolean not null default false,
  result jsonb,
  created_at timestamptz not null default now()
);
create index matches_league_round_idx on public.matches (league_id, season, round);

create table public.match_orders (
  id bigint generated always as identity primary key,
  match_id text not null references public.matches (id) on delete cascade,
  club_id text not null,
  chunk int not null,
  command jsonb not null,
  created_at timestamptz not null default now()
);
create index match_orders_match_idx on public.match_orders (match_id);

alter table public.leagues enable row level security;
alter table public.memberships enable row level security;
alter table public.matches enable row level security;
alter table public.match_orders enable row level security;

-- Signed-in users may see their own membership. Everything else is served by
-- the edge function, which hides the seed and future events of live matches.
create policy "own membership" on public.memberships
  for select to authenticated using ((select auth.uid()) = user_id);
