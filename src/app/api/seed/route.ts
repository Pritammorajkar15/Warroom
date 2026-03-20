import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  const supabase = createServiceClient();
  const scopeCol = auth.orgId ? 'org_id' : 'user_id';
  const scopeVal = auth.orgId ?? auth.userId;
  const scope = auth.orgId
    ? { org_id: auth.orgId, user_id: auth.userId }
    : { user_id: auth.userId };

  const results: Record<string, number> = { teamMembersSeeded: 0, incidentsSeeded: 0, eventLogsSeeded: 0 };

  // ── Seed team members ─────────────────────────
  const { data: existingTeam } = await supabase
    .from('team_members')
    .select('id')
    .eq(scopeCol, scopeVal)
    .limit(1);

  if (!existingTeam?.length) {
    const { data: team } = await supabase
      .from('team_members')
      .insert([
        { ...scope, name: 'Pritam Morajkar', handle: 'pritam.m', role: 'Fullstack Engineer', avatar: 'PM', status: 'online', owns: ['gateway', 'auth'] },
        { ...scope, name: 'Kavita Kanwar',   handle: 'kavita.k', role: 'Backend Engineer',   avatar: 'KK', status: 'online', owns: ['payments', 'stripe'] },
        { ...scope, name: 'Rohan Shah',      handle: 'rohan.s',  role: 'DevOps Engineer',    avatar: 'RS', status: 'busy',   owns: ['db', 'cache'] },
        { ...scope, name: 'Ananya Iyer',     handle: 'ananya.i', role: 'SRE',                avatar: 'AI', status: 'offline', owns: ['users', 'notifs'] },
      ])
      .select();
    results.teamMembersSeeded = team?.length ?? 0;
  }

  // ── Seed resolved incident ────────────────────
  const { data: existingIncidents } = await supabase
    .from('incidents')
    .select('id')
    .eq(scopeCol, scopeVal)
    .limit(1);

  if (!existingIncidents?.length) {
    // ── Incident 1: Auth / Redis Memory Exhaustion (P0, ~2h ago) ─────────
    const resolvedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const createdAt  = new Date(Date.now() - 2 * 60 * 60 * 1000 - 5 * 60 * 1000).toISOString();

    const { data: incident } = await supabase
      .from('incidents')
      .insert({
        ...scope,
        title: 'Auth Service Failure — Redis Memory Exhaustion',
        severity: 'P0',
        status: 'resolved',
        root_cause: 'Redis memory limit reached causing session cache eviction and auth timeouts',
        ai_analysis: `◈ SCANNING SIGNALS ACROSS AUTH + CACHE LAYER...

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
  → Ananya Iyer (users, notifs)`,
        affected_services: ['auth', 'redis', 'gateway', 'users'],
        jira_key: 'TT-089',
        assigned_to: [],
        resolved_at: resolvedAt,
        created_at: createdAt,
        event_logs: [
          '[CRITICAL] redis: Memory 89% — eviction rate 2,400 keys/sec',
          '[ERROR] auth: Redis timeout 850ms — token validation degraded',
          '[ERROR] api-gateway: Auth service 401 cascade — 3,200 sessions affected',
          '[CRITICAL] auth: P99 latency 1,840ms — SLO BREACH',
          '[WARN] users: Session invalidation spike — 3,200 active sessions lost',
          '[CRITICAL] system: P0 DECLARED — assigning response team...',
        ],
        stakeholder_message: `Our authentication service experienced a brief outage due to Redis memory exhaustion. Approximately 3,200 users were logged out unexpectedly.

Our on-call engineers Rohan (Infrastructure) and Ananya (User Systems) were automatically assigned and resolved the issue by scaling the Redis instance and flushing stale cache entries.

Impact: ~3,200 users experienced auth failures for approximately 5 minutes. No data was lost. Token TTL policy has been updated to prevent recurrence. A full post-mortem will be shared within 24 hours.`,
        duration_seconds: 318,
      })
      .select()
      .single();

    if (incident) {
      results.incidentsSeeded += 1;

      // Seed matching event logs
      const { data: logs } = await supabase
        .from('event_logs')
        .insert([
          { ...scope, service_slug: 'redis',      level: 'CRITICAL', message: 'Memory 89% — eviction rate 2,400 keys/sec',           source: 'simulated' },
          { ...scope, service_slug: 'auth',       level: 'ERROR',    message: 'Redis timeout 850ms — token validation degraded',       source: 'simulated' },
          { ...scope, service_slug: 'api-gateway',level: 'ERROR',    message: 'Auth service 401 cascade — 3,200 sessions affected',    source: 'simulated' },
          { ...scope, service_slug: 'auth',       level: 'CRITICAL', message: 'P99 latency 1,840ms — SLO BREACH',                     source: 'simulated' },
          { ...scope, service_slug: 'users',      level: 'WARN',     message: 'Session invalidation spike — 3,200 active sessions lost',source: 'simulated' },
          { ...scope, service_slug: 'system',     level: 'CRITICAL', message: 'P0 DECLARED — assigning response team...',             source: 'simulated' },
        ])
        .select();
      results.eventLogsSeeded += logs?.length ?? 0;
    }

    // ── Incident 2: DB Connection Pool Exhaustion (P1, ~5h ago) ──────────
    const inc2CreatedAt  = new Date(Date.now() - 5 * 60 * 60 * 1000 - 12 * 60 * 1000).toISOString();
    const inc2ResolvedAt = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();

    const { data: incident2 } = await supabase
      .from('incidents')
      .insert({
        ...scope,
        title: 'Database Connection Pool Exhausted — Transaction Backlog',
        severity: 'P1',
        status: 'resolved',
        root_cause: 'PostgreSQL max_connections (100) reached due to leaked connections in payments worker',
        ai_analysis: `◈ SCANNING SIGNALS ACROSS DB + PAYMENTS LAYER...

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
  → Rohan Shah (db, cache)`,
        affected_services: ['db', 'payments', 'gateway'],
        jira_key: 'TT-091',
        assigned_to: [],
        resolved_at: inc2ResolvedAt,
        created_at: inc2CreatedAt,
        event_logs: [
          '[WARN] db: Connection pool utilization 85% — 85/100 connections active',
          '[ERROR] db: Connection pool exhausted (100/100) — new requests queuing',
          '[ERROR] payments: DB connection timeout 5,000ms — transaction failed',
          '[CRITICAL] payments: Transaction failure rate 68% — checkout degraded',
          '[ERROR] api-gateway: 503 on /checkout — upstream db unavailable',
          '[CRITICAL] system: P1 DECLARED — DB connection leak detected',
        ],
        stakeholder_message: `Our database connection pool reached capacity due to a connection leak in the payments worker, causing checkout failures for approximately 12 minutes.

Engineers Kavita (Payments) and Rohan (Infrastructure) were automatically assigned and resolved the issue by deploying a hotfix and recycling the connection pool.

Impact: ~4,100 failed checkout attempts. A PgBouncer connection pooler is being added to prevent recurrence. Full post-mortem within 24 hours.`,
        duration_seconds: 732,
      })
      .select()
      .single();

    if (incident2) {
      results.incidentsSeeded += 1;

      const { data: logs2 } = await supabase
        .from('event_logs')
        .insert([
          { ...scope, service_slug: 'db',         level: 'WARN',     message: 'Connection pool utilization 85% — 85/100 active',        source: 'simulated' },
          { ...scope, service_slug: 'db',         level: 'ERROR',    message: 'Connection pool exhausted (100/100) — requests queuing',  source: 'simulated' },
          { ...scope, service_slug: 'payments',   level: 'ERROR',    message: 'DB connection timeout 5,000ms — transaction failed',      source: 'simulated' },
          { ...scope, service_slug: 'payments',   level: 'CRITICAL', message: 'Transaction failure rate 68% — checkout degraded',        source: 'simulated' },
          { ...scope, service_slug: 'api-gateway',level: 'ERROR',    message: '503 on /checkout — upstream db unavailable',              source: 'simulated' },
          { ...scope, service_slug: 'system',     level: 'CRITICAL', message: 'P1 DECLARED — DB connection leak detected',               source: 'simulated' },
        ])
        .select();
      results.eventLogsSeeded += logs2?.length ?? 0;
    }

    // ── Incident 3: API Gateway High Latency (P1, ~26h ago) ──────────────
    const inc3CreatedAt  = new Date(Date.now() - 26 * 60 * 60 * 1000 - 8 * 60 * 1000).toISOString();
    const inc3ResolvedAt = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();

    const { data: incident3 } = await supabase
      .from('incidents')
      .insert({
        ...scope,
        title: 'API Gateway P99 Latency 4,200ms — CDN Config Regression',
        severity: 'P1',
        status: 'resolved',
        root_cause: 'Bad CDN cache-control headers in v2.3.1 deploy caused all requests to bypass edge cache and hit origin',
        ai_analysis: `◈ SCANNING SIGNALS ACROSS GATEWAY + CDN LAYER...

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
  → Pritam Morajkar (gateway, auth)`,
        affected_services: ['gateway', 'auth', 'payments'],
        jira_key: 'TT-092',
        assigned_to: [],
        resolved_at: inc3ResolvedAt,
        created_at: inc3CreatedAt,
        event_logs: [
          '[INFO] system: Deploy v2.3.1 started — gateway, auth services',
          '[WARN] gateway: CDN cache-hit rate dropped from 78% to 12%',
          '[ERROR] gateway: P99 latency 2,100ms — origin overloaded',
          '[CRITICAL] gateway: P99 latency 4,200ms — SLO BREACH (threshold 500ms)',
          '[ERROR] auth: CPU 94% — connection saturation from cache miss storm',
          '[CRITICAL] system: P1 DECLARED — CDN regression in v2.3.1',
        ],
        stakeholder_message: `A configuration regression in deploy v2.3.1 caused our CDN to stop caching API responses, flooding our origin servers with 6x normal traffic volume.

Engineer Pritam (Gateway/Auth) was automatically assigned and resolved the incident by reverting the cache-control headers and triggering a CDN cache warm-up.

Impact: API latency was elevated (up to 4.2s P99) for approximately 8 minutes. No data loss occurred. A CDN config validator has been added to our CI pipeline to prevent recurrence.`,
        duration_seconds: 487,
      })
      .select()
      .single();

    if (incident3) {
      results.incidentsSeeded += 1;

      const { data: logs3 } = await supabase
        .from('event_logs')
        .insert([
          { ...scope, service_slug: 'system',     level: 'INFO',     message: 'Deploy v2.3.1 started — gateway, auth services',          source: 'simulated' },
          { ...scope, service_slug: 'gateway',    level: 'WARN',     message: 'CDN cache-hit rate dropped from 78% to 12%',               source: 'simulated' },
          { ...scope, service_slug: 'gateway',    level: 'ERROR',    message: 'P99 latency 2,100ms — origin overloaded',                  source: 'simulated' },
          { ...scope, service_slug: 'gateway',    level: 'CRITICAL', message: 'P99 latency 4,200ms — SLO BREACH (threshold 500ms)',       source: 'simulated' },
          { ...scope, service_slug: 'auth',       level: 'ERROR',    message: 'CPU 94% — connection saturation from cache miss storm',    source: 'simulated' },
          { ...scope, service_slug: 'system',     level: 'CRITICAL', message: 'P1 DECLARED — CDN regression in v2.3.1',                  source: 'simulated' },
        ])
        .select();
      results.eventLogsSeeded += logs3?.length ?? 0;
    }
  }

  return Response.json({ ok: true, ...results });
}
