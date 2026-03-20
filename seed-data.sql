-- ============================================================
-- WarRoom.ai — Seed Data
-- Run this in Supabase SQL Editor AFTER running schema.sql
-- Safe to re-run: skips if data already exists for first user
-- ============================================================

-- Step 1: Ensure profile exists for first auth user
DO $$ DECLARE
  v_uid uuid;
  v_has_data boolean;
BEGIN
  SELECT id INTO v_uid FROM profiles ORDER BY created_at LIMIT 1;
  IF v_uid IS NULL THEN
    SELECT id INTO v_uid FROM auth.users ORDER BY created_at LIMIT 1;
    IF v_uid IS NULL THEN
      RAISE EXCEPTION 'No users found. Sign up at /auth first, then re-run this script.';
    END IF;
    INSERT INTO profiles (id, account_type, full_name)
      VALUES (v_uid, 'individual', '') ON CONFLICT (id) DO NOTHING;
  END IF;

  -- Skip if team_members already seeded for this user
  SELECT EXISTS(SELECT 1 FROM team_members WHERE user_id = v_uid LIMIT 1) INTO v_has_data;
  IF v_has_data THEN
    RAISE NOTICE 'Seed data already exists for user %. Skipping.', v_uid;
    RETURN;
  END IF;

  -- ── Team Members ─────────────────────────────────────────────
  INSERT INTO team_members (name, handle, role, avatar, status, owns, user_id) VALUES
    ('Pritam Morajkar', 'pritam.m', 'Fullstack Engineer', 'PM', 'online',  ARRAY['gateway','auth'],    v_uid),
    ('Kavita Kanwar',   'kavita.k', 'Backend Engineer',   'KK', 'online',  ARRAY['payments','stripe'], v_uid),
    ('Rohan Shah',      'rohan.s',  'DevOps Engineer',    'RS', 'busy',    ARRAY['db','cache'],        v_uid),
    ('Ananya Iyer',     'ananya.i', 'SRE',                'AI', 'offline', ARRAY['users','notifs'],    v_uid);

  -- ── Incident 1: Auth / Redis Memory Exhaustion (P0) ──────────
  INSERT INTO incidents (
  title, severity, status, root_cause, ai_analysis,
  affected_services, jira_key, assigned_to,
  resolved_at, created_at, event_logs, stakeholder_message,
  duration_seconds, user_id
) VALUES (
  'Auth Service Failure — Redis Memory Exhaustion',
  'P0', 'resolved',
  'Redis memory limit reached causing session cache eviction and auth timeouts',
  '◈ SCANNING SIGNALS ACROSS AUTH + CACHE LAYER...

✦ ROOT CAUSE IDENTIFIED ─────────────────
  Redis memory limit (89%) reached — ALLKEYS-LRU eviction invalidating active sessions

✦ CASCADE CHAIN ─────────────────────────
  Redis OOM → session cache eviction (2,400 keys/sec)
  → auth token validation timeout 850ms
  → api-gateway 401 cascade for 3,200 sessions
  → auth endpoint retry storm (+340% traffic spike)

✦ IMPACT ────────────────────────────────
  ⚠  ~3,200 users forcibly logged out
  ⚠  Auth API error rate 41%
  ⚠  P99 latency 1,840ms — SLO breached (threshold: 200ms)

✦ RECOMMENDED ACTIONS ───────────────────
  [1] Scale Redis to 8GB or flush stale session keys immediately
  [2] Reduce token TTL from 7d → 24h to limit cache growth
  [3] Set Redis memory alert threshold to 75%

✦ AUTO-ASSIGNED ─────────────────────────
  → Rohan Shah (db, cache)
  → Ananya Iyer (users, notifs)',
  ARRAY['auth','redis','gateway','users'],
  'TT-089', ARRAY[]::text[],
  NOW() - INTERVAL '2 hours',
  NOW() - INTERVAL '2 hours 5 minutes',
  ARRAY[
    '[CRITICAL] redis: Memory 89% — eviction rate 2,400 keys/sec',
    '[ERROR] auth: Redis timeout 850ms — token validation degraded',
    '[ERROR] api-gateway: Auth service 401 cascade — 3,200 sessions affected',
    '[CRITICAL] auth: P99 latency 1,840ms — SLO BREACH',
    '[WARN] users: Session invalidation spike — 3,200 active sessions lost',
    '[CRITICAL] system: P0 DECLARED — assigning response team...'
  ],
  'Our authentication service experienced a brief outage due to Redis memory exhaustion. Approximately 3,200 users were logged out unexpectedly.

Our on-call engineers Rohan (Infrastructure) and Ananya (User Systems) were automatically assigned and resolved the issue by scaling the Redis instance and flushing stale cache entries.

Impact: ~3,200 users experienced auth failures for approximately 5 minutes. No data was lost. Token TTL policy has been updated to prevent recurrence.',
  318,
  v_uid
);

  -- ── Incident 2: DB Connection Pool Exhaustion (P1) ───────────
  INSERT INTO incidents (
  title, severity, status, root_cause, ai_analysis,
  affected_services, jira_key, assigned_to,
  resolved_at, created_at, event_logs, stakeholder_message,
  duration_seconds, user_id
) VALUES (
  'Database Connection Pool Exhausted — Transaction Backlog',
  'P1', 'resolved',
  'PostgreSQL max_connections (100) reached due to leaked connections in payments worker',
  '◈ SCANNING SIGNALS ACROSS DB + PAYMENTS LAYER...

✦ ROOT CAUSE IDENTIFIED ─────────────────
  PostgreSQL max_connections (100) exhausted — leaked connections
  in payments-worker (missing connection.close() on timeout path)

✦ CASCADE CHAIN ─────────────────────────
  Connection leak rate: +3 connections/min for 40min
  → Pool exhausted at 100/100 connections
  → New DB requests queue → timeout after 5s
  → Payments service: transaction failure rate 68%
  → API gateway: 503 on checkout endpoints

✦ IMPACT ────────────────────────────────
  ⚠  ~4,100 failed checkout attempts
  ⚠  Payments error rate 68% for 12 minutes
  ⚠  ~$180/min revenue impact

✦ RECOMMENDED ACTIONS ───────────────────
  [1] Deploy payments-worker hotfix (connection.close() in finally block)
  [2] Add PgBouncer connection pooler in front of Postgres
  [3] Set connection leak alert: pool utilization > 80%

✦ AUTO-ASSIGNED ─────────────────────────
  → Kavita Kanwar (payments, stripe)
  → Rohan Shah (db, cache)',
  ARRAY['db','payments','gateway'],
  'TT-091', ARRAY[]::text[],
  NOW() - INTERVAL '5 hours',
  NOW() - INTERVAL '5 hours 12 minutes',
  ARRAY[
    '[WARN] db: Connection pool utilization 85% — 85/100 connections active',
    '[ERROR] db: Connection pool exhausted (100/100) — new requests queuing',
    '[ERROR] payments: DB connection timeout 5,000ms — transaction failed',
    '[CRITICAL] payments: Transaction failure rate 68% — checkout degraded',
    '[ERROR] api-gateway: 503 on /checkout — upstream db unavailable',
    '[CRITICAL] system: P1 DECLARED — DB connection leak detected'
  ],
  'Our database connection pool reached capacity due to a connection leak in the payments worker, causing checkout failures for approximately 12 minutes.

Engineers Kavita (Payments) and Rohan (Infrastructure) were automatically assigned and resolved the issue by deploying a hotfix and recycling the connection pool.

Impact: ~4,100 failed checkout attempts. A PgBouncer connection pooler is being added to prevent recurrence. Full post-mortem within 24 hours.',
  732,
  v_uid
);

  -- ── Incident 3: API Gateway CDN Config Regression (P1) ───────
  INSERT INTO incidents (
  title, severity, status, root_cause, ai_analysis,
  affected_services, jira_key, assigned_to,
  resolved_at, created_at, event_logs, stakeholder_message,
  duration_seconds, user_id
) VALUES (
  'API Gateway P99 Latency 4,200ms — CDN Config Regression',
  'P1', 'resolved',
  'Bad CDN cache-control headers in v2.3.1 deploy caused all requests to bypass edge cache and hit origin',
  '◈ SCANNING SIGNALS ACROSS GATEWAY + CDN LAYER...

✦ ROOT CAUSE IDENTIFIED ─────────────────
  CDN cache-control regression in v2.3.1 deploy
  Cache-Control: no-store accidentally set on all API responses
  → 100% cache miss rate → full origin hit storm

✦ CASCADE CHAIN ─────────────────────────
  Deploy v2.3.1 at 14:32 UTC
  → CDN cache-hit rate: 78% → 0% in 4min
  → Origin request rate: 2,840 → 18,400 req/s
  → Gateway P99 latency: 45ms → 4,200ms
  → Auth + payments services CPU 94%

✦ IMPACT ────────────────────────────────
  ⚠  P99 latency 4,200ms for 8 minutes (SLO: <500ms)
  ⚠  ~23,000 requests degraded
  ⚠  No data loss — pure latency impact

✦ RECOMMENDED ACTIONS ───────────────────
  [1] Revert CDN cache-control headers or redeploy v2.3.0
  [2] Add CDN cache-hit rate alert (threshold < 60%)
  [3] Add pre-deploy CDN config validation to CI pipeline

✦ AUTO-ASSIGNED ─────────────────────────
  → Pritam Morajkar (gateway, auth)',
  ARRAY['gateway','auth','payments'],
  'TT-092', ARRAY[]::text[],
  NOW() - INTERVAL '26 hours',
  NOW() - INTERVAL '26 hours 8 minutes',
  ARRAY[
    '[INFO] system: Deploy v2.3.1 started — gateway, auth services',
    '[WARN] gateway: CDN cache-hit rate dropped from 78% to 12%',
    '[ERROR] gateway: P99 latency 2,100ms — origin overloaded',
    '[CRITICAL] gateway: P99 latency 4,200ms — SLO BREACH (threshold 500ms)',
    '[ERROR] auth: CPU 94% — connection saturation from cache miss storm',
    '[CRITICAL] system: P1 DECLARED — CDN regression in v2.3.1'
  ],
  'A configuration regression in deploy v2.3.1 caused our CDN to stop caching API responses, flooding our origin servers with 6x normal traffic volume.

Engineer Pritam (Gateway/Auth) was automatically assigned and resolved the incident by reverting the cache-control headers and triggering a CDN cache warm-up.

Impact: API latency was elevated (up to 4.2s P99) for approximately 8 minutes. No data loss occurred. A CDN config validator has been added to our CI pipeline to prevent recurrence.',
  487,
  v_uid
);

  -- ── Event Logs ───────────────────────────────────────────────
  INSERT INTO event_logs (service_slug, level, message, source, user_id) VALUES
    ('redis',       'CRITICAL', 'Memory 89% — eviction rate 2,400 keys/sec',            'simulated', v_uid),
    ('auth',        'ERROR',    'Redis timeout 850ms — token validation degraded',        'simulated', v_uid),
    ('api-gateway', 'ERROR',    'Auth service 401 cascade — 3,200 sessions affected',    'simulated', v_uid),
    ('auth',        'CRITICAL', 'P99 latency 1,840ms — SLO BREACH',                     'simulated', v_uid),
    ('users',       'WARN',     'Session invalidation spike — 3,200 active sessions lost','simulated', v_uid),
    ('system',      'CRITICAL', 'P0 DECLARED — assigning response team...',              'simulated', v_uid),
    ('db',          'WARN',     'Connection pool utilization 85% — 85/100 active',       'simulated', v_uid),
    ('db',          'ERROR',    'Connection pool exhausted (100/100) — requests queuing', 'simulated', v_uid),
    ('payments',    'ERROR',    'DB connection timeout 5,000ms — transaction failed',    'simulated', v_uid),
    ('payments',    'CRITICAL', 'Transaction failure rate 68% — checkout degraded',      'simulated', v_uid),
    ('api-gateway', 'ERROR',    '503 on /checkout — upstream db unavailable',            'simulated', v_uid),
    ('system',      'CRITICAL', 'P1 DECLARED — DB connection leak detected',             'simulated', v_uid),
    ('system',      'INFO',     'Deploy v2.3.1 started — gateway, auth services',        'simulated', v_uid),
    ('gateway',     'WARN',     'CDN cache-hit rate dropped from 78% to 12%',            'simulated', v_uid),
    ('gateway',     'ERROR',    'P99 latency 2,100ms — origin overloaded',               'simulated', v_uid),
    ('gateway',     'CRITICAL', 'P99 latency 4,200ms — SLO BREACH (threshold 500ms)',   'simulated', v_uid),
    ('auth',        'ERROR',    'CPU 94% — connection saturation from cache miss storm', 'simulated', v_uid),
    ('system',      'CRITICAL', 'P1 DECLARED — CDN regression in v2.3.1',               'simulated', v_uid);

END $$;
