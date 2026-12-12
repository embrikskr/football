-- A club can sit out a season. Paused clubs leave their league and wait here;
-- their members keep a membership without a league.
alter table public.memberships alter column league_id drop not null;

create table public.parked (
  club_id text primary key,
  club jsonb not null,
  mode text not null check (mode in ('normal', 'test')),
  division int not null check (division between 1 and 5),
  season int not null,
  reason text not null default 'pause',
  parked_at timestamptz not null default now()
);
alter table public.parked enable row level security;
