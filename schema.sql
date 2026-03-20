-- ============================================================
-- WarRoom.ai — Full Database Schema
-- Run this in your Supabase SQL editor (Dashboard → SQL Editor)
-- Safe to re-run: uses IF NOT EXISTS + IF EXISTS guards
-- ============================================================

-- ── 1. PROFILES ─────────────────────────────────────────────
-- One per auth.users row. Created by the app after signup.
create table if not exists profiles (
  id            uuid        primary key references auth.users(id) on delete cascade,
  account_type  text        not null check (account_type in ('individual', 'organization')),
  full_name     text        not null default '',
  phone         text,
  company_name  text,
  role_title    text,
  org_id        uuid,       -- FK added below after organizations table
  created_at    timestamptz default now()
);

-- ── 2. ORGANIZATIONS ────────────────────────────────────────
create table if not exists organizations (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  slug       text        unique not null,
  plan       text        not null default 'free' check (plan in ('free', 'pro', 'enterprise')),
  owner_id   uuid        references profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- Now add the FK from profiles → organizations
do $$ begin
  alter table profiles
    add constraint profiles_org_id_fkey
    foreign key (org_id) references organizations(id) on delete set null;
exception when duplicate_object then null;
end $$;

-- ── 3. ORG MEMBERS ──────────────────────────────────────────
-- Links profiles to organizations (supports multi-user orgs later)
create table if not exists org_members (
  id        uuid        primary key default gen_random_uuid(),
  org_id    uuid        not null references organizations(id) on delete cascade,
  user_id   uuid        not null references profiles(id) on delete cascade,
  role      text        not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  joined_at timestamptz default now(),
  unique(org_id, user_id)
);

-- ── 4. INCIDENTS (existing table — create if not exists + add new columns) ──
create table if not exists incidents (
  id                  uuid        primary key default gen_random_uuid(),
  title               text        not null,
  severity            text        not null check (severity in ('P0', 'P1', 'P2', 'P3')),
  status              text        not null default 'triggered' check (status in ('triggered', 'investigating', 'resolved')),
  root_cause          text,
  ai_analysis         text,
  affected_services   text[]      default '{}',
  jira_key            text,
  assigned_to         text[]      default '{}',
  resolved_at         timestamptz,
  event_logs          text[]      default '{}',
  stakeholder_message text,
  replay_analysis     text,
  duration_seconds    integer,
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

-- Add multi-tenancy columns to incidents
alter table incidents add column if not exists org_id  uuid references organizations(id) on delete cascade;
alter table incidents add column if not exists user_id uuid references profiles(id) on delete cascade;

-- ── 5. TEAM MEMBERS (existing table — create if not exists + add new columns) ──
create table if not exists team_members (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null,
  handle     text        not null,
  role       text        not null,
  avatar     text,
  status     text        not null default 'online' check (status in ('online', 'busy', 'offline')),
  owns       text[]      default '{}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Add multi-tenancy + profile link columns to team_members
alter table team_members add column if not exists org_id     uuid references organizations(id) on delete cascade;
alter table team_members add column if not exists user_id    uuid references profiles(id) on delete cascade;
alter table team_members add column if not exists profile_id uuid references profiles(id) on delete set null;

-- ── 6. EVENT LOGS (existing table — create if not exists + add new columns) ──
create table if not exists event_logs (
  id           uuid        primary key default gen_random_uuid(),
  service_slug text        not null,
  level        text        not null check (level in ('CRITICAL', 'ERROR', 'WARN', 'INFO', 'SUCCESS')),
  message      text        not null,
  metadata     jsonb,
  source       text        not null default 'live' check (source in ('live', 'simulated')),
  created_at   timestamptz default now()
);

-- Add multi-tenancy columns to event_logs
alter table event_logs add column if not exists org_id  uuid references organizations(id) on delete cascade;
alter table event_logs add column if not exists user_id uuid references profiles(id) on delete cascade;

-- ── 7. INDEXES ──────────────────────────────────────────────
create index if not exists incidents_org_id_idx    on incidents(org_id);
create index if not exists incidents_user_id_idx   on incidents(user_id);
create index if not exists incidents_status_idx    on incidents(status);
create index if not exists incidents_created_idx   on incidents(created_at desc);

create index if not exists team_members_org_id_idx  on team_members(org_id);
create index if not exists team_members_user_id_idx on team_members(user_id);

create index if not exists event_logs_org_id_idx    on event_logs(org_id);
create index if not exists event_logs_user_id_idx   on event_logs(user_id);
create index if not exists event_logs_created_idx   on event_logs(created_at desc);

-- ── 8. UPDATED_AT TRIGGER ───────────────────────────────────
create or replace function update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_incidents_updated_at on incidents;
create trigger set_incidents_updated_at
  before update on incidents
  for each row execute function update_updated_at_column();

drop trigger if exists set_team_members_updated_at on team_members;
create trigger set_team_members_updated_at
  before update on team_members
  for each row execute function update_updated_at_column();

-- ── 9. ROW LEVEL SECURITY ───────────────────────────────────
alter table profiles     enable row level security;
alter table organizations enable row level security;
alter table org_members  enable row level security;
alter table incidents    enable row level security;
alter table team_members enable row level security;
alter table event_logs   enable row level security;

-- Profiles: users can only see/edit their own
drop policy if exists "profiles_select_own" on profiles;
create policy "profiles_select_own" on profiles
  for select using (id = auth.uid());

drop policy if exists "profiles_insert_own" on profiles;
create policy "profiles_insert_own" on profiles
  for insert with check (id = auth.uid());

drop policy if exists "profiles_update_own" on profiles;
create policy "profiles_update_own" on profiles
  for update using (id = auth.uid());

-- Organizations: visible to all org members
drop policy if exists "organizations_select_members" on organizations;
create policy "organizations_select_members" on organizations
  for select using (
    id in (select org_id from org_members where user_id = auth.uid())
  );

drop policy if exists "organizations_insert_owner" on organizations;
create policy "organizations_insert_owner" on organizations
  for insert with check (owner_id = auth.uid());

drop policy if exists "organizations_update_owner" on organizations;
create policy "organizations_update_owner" on organizations
  for update using (owner_id = auth.uid());

-- Org members: visible within same org
drop policy if exists "org_members_select" on org_members;
create policy "org_members_select" on org_members
  for select using (
    org_id in (select org_id from org_members where user_id = auth.uid())
  );

drop policy if exists "org_members_insert_owner" on org_members;
create policy "org_members_insert_owner" on org_members
  for insert with check (
    org_id in (
      select id from organizations where owner_id = auth.uid()
    )
  );

-- Incidents: scoped to user's org or individual user_id
drop policy if exists "incidents_scoped" on incidents;
create policy "incidents_scoped" on incidents
  for all using (
    user_id = auth.uid()
    or org_id in (select org_id from org_members where user_id = auth.uid())
  );

-- Team members: scoped to user's org or individual user_id
drop policy if exists "team_members_scoped" on team_members;
create policy "team_members_scoped" on team_members
  for all using (
    user_id = auth.uid()
    or org_id in (select org_id from org_members where user_id = auth.uid())
  );

-- Event logs: scoped to user's org or individual user_id
drop policy if exists "event_logs_scoped" on event_logs;
create policy "event_logs_scoped" on event_logs
  for all using (
    user_id = auth.uid()
    or org_id in (select org_id from org_members where user_id = auth.uid())
  );

-- ── DONE ────────────────────────────────────────────────────
-- After running this, set SUPABASE_SERVICE_ROLE_KEY in .env.local
-- The app API routes use the service role key to bypass RLS and
-- manually scope queries by user_id / org_id from the JWT.
