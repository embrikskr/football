-- Clubs with several members. Roles live in the league document; this table
-- only maps one-time invite codes to clubs. Clients never read it directly.
create table public.invites (
  code text primary key,
  club_id text not null,
  role text not null check (role in ('coach', 'director')),
  created_by uuid references auth.users (id) on delete cascade,
  used_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index invites_club_idx on public.invites (club_id);
alter table public.invites enable row level security;

-- Several users can now share a club_id. Used for "last seen" in the club.
alter table public.memberships add column last_seen timestamptz;
create index memberships_club_idx on public.memberships (club_id);
