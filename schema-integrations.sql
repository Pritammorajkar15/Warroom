-- ============================================================
-- WarRoom.ai — Integrations Schema (additive only)
-- Run this in your Supabase SQL editor AFTER schema.sql
-- Safe to re-run: all statements are idempotent
-- Does NOT touch any existing tables.
-- ============================================================

-- ── USER INTEGRATIONS ────────────────────────────────────────
-- Stores Slack + Jira credentials per user/org
-- Structured to support both paste-based (now) and OAuth (later)
create table if not exists user_integrations (
  id        uuid        primary key default gen_random_uuid(),
  user_id   uuid        references profiles(id) on delete cascade,
  org_id    uuid        references organizations(id) on delete cascade,

  -- Slack (paste-based now)
  slack_webhook_url          text,
  slack_channel_incidents    text   default '#incidents',
  slack_channel_general      text   default '#general',
  -- Slack OAuth fields (null now, populated when OAuth added later)
  slack_access_token         text,
  slack_team_id              text,
  slack_bot_token            text,
  slack_connected_at         timestamptz,

  -- Jira (paste-based now)
  jira_domain                text,   -- e.g. yourcompany.atlassian.net
  jira_email                 text,
  jira_api_token             text,
  jira_project_key           text    default 'WAR',
  -- Jira OAuth fields (null now, populated when OAuth added later)
  jira_access_token          text,
  jira_cloud_id              text,
  jira_connected_at          timestamptz,

  created_at  timestamptz default now(),
  updated_at  timestamptz default now(),

  unique(user_id)
);

-- RLS
alter table user_integrations enable row level security;

drop policy if exists "integrations_scoped" on user_integrations;
create policy "integrations_scoped" on user_integrations
  for all using (
    user_id = auth.uid()
    or org_id in (select org_id from org_members where user_id = auth.uid())
  );

-- Updated_at trigger (reuses the function created in schema.sql)
drop trigger if exists set_integrations_updated_at on user_integrations;
create trigger set_integrations_updated_at
  before update on user_integrations
  for each row execute function update_updated_at_column();

-- Indexes
create index if not exists integrations_user_id_idx on user_integrations(user_id);
create index if not exists integrations_org_id_idx  on user_integrations(org_id);

-- ── DONE ────────────────────────────────────────────────────
-- Run in Supabase SQL Editor to add job descriptions to team members
alter table team_members add column if not exists description text;
