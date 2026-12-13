-- Secret Cloud multiplayer presence & location invites (for ad-labs Supabase project).
-- Uses self-declared name/email keys (no password auth yet, matching 0001_secret_cloud_plan_review.sql).
-- Enables persistent cross-device invites even when the sender closes the app before the recipient opens it.

create table if not exists public.secret_cloud_presence (
  user_key text primary key check (char_length(user_key) between 1 and 80),
  display_name text not null check (char_length(display_name) between 1 and 80),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  heading double precision not null default 0,
  region_id text check (char_length(region_id) <= 80),
  region_name text check (char_length(region_name) <= 120),
  online boolean not null default true,
  last_seen timestamptz not null default now()
);

create index if not exists secret_cloud_presence_last_seen_idx
  on public.secret_cloud_presence (last_seen desc);

create table if not exists public.secret_cloud_invites (
  id bigint generated always as identity primary key,
  invite_uid text not null unique check (char_length(invite_uid) between 4 and 96),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  from_key text not null check (char_length(from_key) between 1 and 80),
  from_name text not null check (char_length(from_name) between 1 and 80),
  to_key text not null check (char_length(to_key) between 1 and 80),
  to_name text not null check (char_length(to_name) between 1 and 80),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  region_id text check (char_length(region_id) <= 80),
  region_name text check (char_length(region_name) <= 120),
  status text not null default 'pending' check (status in ('pending', 'dismissed', 'accepted', 'cleared')),
  land_lat double precision check (land_lat is null or land_lat between -90 and 90),
  land_lon double precision check (land_lon is null or land_lon between -180 and 180)
);

create index if not exists secret_cloud_invites_to_status_idx
  on public.secret_cloud_invites (to_key, status, created_at desc);

create index if not exists secret_cloud_invites_from_created_idx
  on public.secret_cloud_invites (from_key, created_at desc);

grant select, insert, update on public.secret_cloud_presence to anon, authenticated;
grant select, insert, update on public.secret_cloud_invites to anon, authenticated;
grant usage, select on sequence public.secret_cloud_invites_id_seq to anon, authenticated;

alter table public.secret_cloud_presence enable row level security;
alter table public.secret_cloud_invites enable row level security;

create policy secret_cloud_presence_select on public.secret_cloud_presence
  for select to anon, authenticated using (true);
create policy secret_cloud_presence_insert on public.secret_cloud_presence
  for insert to anon, authenticated with check (true);
create policy secret_cloud_presence_update on public.secret_cloud_presence
  for update to anon, authenticated using (true) with check (true);

create policy secret_cloud_invites_select on public.secret_cloud_invites
  for select to anon, authenticated using (true);
create policy secret_cloud_invites_insert on public.secret_cloud_invites
  for insert to anon, authenticated with check (status = 'pending');
create policy secret_cloud_invites_update on public.secret_cloud_invites
  for update to anon, authenticated
  using (status in ('pending', 'dismissed', 'accepted'))
  with check (status in ('pending', 'dismissed', 'accepted', 'cleared'));

-- Only status, landing coordinates, and updated_at may change on an existing invite row.
create or replace function public.secret_cloud_invites_guard_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - array['status', 'land_lat', 'land_lon', 'updated_at'])
     is distinct from (to_jsonb(old) - array['status', 'land_lat', 'land_lon', 'updated_at']) then
    raise exception 'Only status, land_lat, land_lon, and updated_at may change on secret_cloud_invites';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists secret_cloud_invites_guard_update on public.secret_cloud_invites;
create trigger secret_cloud_invites_guard_update
  before update on public.secret_cloud_invites
  for each row execute function public.secret_cloud_invites_guard_update();
