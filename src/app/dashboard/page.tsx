"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Nav from "@/components/dashboard/Nav";
import ServiceTopology, {
  ServiceHealth,
} from "@/components/dashboard/ServiceTopology";
import AICommander, { Phase } from "@/components/dashboard/AICommander";
import LogStream, { LogEntry } from "@/components/dashboard/LogStream";
import TeamPanel, { TeamMember } from "@/components/dashboard/TeamPanel";
import TeamManagement from "@/components/dashboard/TeamManagement";
import IncidentList, { Incident } from "@/components/dashboard/IncidentList";
import IncidentHistory from "@/components/dashboard/IncidentHistory";
import Timeline, { TimelineEntry } from "@/components/dashboard/Timeline";

// ── Constants ─────────────────────────────────
const DEFAULT_SERVICES: ServiceHealth = {
  gateway: 100,
  auth: 100,
  payments: 100,
  users: 100,
  notifs: 100,
  db: 100,
  cache: 100,
  stripe: 100,
};

const DEGRADED_SERVICES: ServiceHealth = {
  payments: 8,
  db: 42,
  cache: 65,
  auth: 58,
  gateway: 38,
  stripe: 12,
  users: 72,
  notifs: 85,
};


const INCIDENT_LOGS: {
  level: LogEntry["level"];
  service: string;
  message: string;
}[] = [
  {
    level: "CRITICAL",
    service: "payments",
    message: "Circuit breaker OPEN — 47 failures/min threshold exceeded",
  },
  {
    level: "ERROR",
    service: "api-gateway",
    message: "Upstream payments-svc unavailable — returning 503",
  },
  {
    level: "ERROR",
    service: "payments",
    message: "Stripe API timeout 30000ms — connection refused",
  },
  {
    level: "CRITICAL",
    service: "database",
    message: "Deadlock on transactions table — retry storm active",
  },
  {
    level: "WARN",
    service: "redis",
    message: "Memory 89% — eviction rate 2,400 keys/sec",
  },
  {
    level: "ERROR",
    service: "auth",
    message: "Redis timeout 850ms — token validation degraded",
  },
  {
    level: "CRITICAL",
    service: "api-gateway",
    message: "Error rate 34% — SLO BREACH in T-4 minutes",
  },
  {
    level: "CRITICAL",
    service: "system",
    message: "P0 DECLARED — assigning response team...",
  },
];


// Demo incident's affected services — used by triggerIncident + startAnalysis + finishAnalysis
const DEMO_AFFECTED_SERVICES = ["payments", "stripe", "db", "gateway", "auth", "cache"];

function buildStakeholderMessage(
  incidentTitle: string,
  severity: string,
  affectedServices: string[],
  assignedMembers: TeamMember[]
): string {
  const svcList = affectedServices.slice(0, 5).join(', ');
  const assigneeList = assignedMembers.length > 0
    ? assignedMembers
        .map((m) => {
          const relevant = m.owns.filter((s) => affectedServices.includes(s));
          return `${m.name.split(' ')[0]}${relevant.length ? ` (${relevant.join(', ')})` : ''}`;
        })
        .join(' and ')
    : 'our on-call engineers';
  const verb = assignedMembers.length > 1 ? 'are' : 'is';
  return `[${severity} INCIDENT] — ${incidentTitle}

We are currently investigating a service degradation affecting: ${svcList}.

${assigneeList} ${verb} actively responding. We will share updates every 30 minutes until resolved. No customer data has been affected at this time.

— WarRoom AI (auto-generated · edit before sending)`;
}

function slugToTopologyKey(service: string): keyof ServiceHealth | null {
  const s = service.toLowerCase();
  if (s.includes('gateway') || s.includes('nginx') || s.includes('ingress') || s.includes('api')) return 'gateway';
  if (s.includes('auth') || s.includes('login') || s.includes('session') || s.includes('sso')) return 'auth';
  if (s.includes('payment') || s.includes('billing') || s.includes('checkout')) return 'payments';
  if (s.includes('stripe')) return 'stripe';
  if (s.includes('user') || s.includes('account') || s.includes('profile')) return 'users';
  if (s.includes('notif') || s.includes('email') || s.includes('push') || s.includes('sms')) return 'notifs';
  if (s.includes('db') || s.includes('database') || s.includes('postgres') || s.includes('mysql') || s.includes('mongo')) return 'db';
  if (s.includes('cache') || s.includes('redis') || s.includes('memcache')) return 'cache';
  return null;
}

function makeTimestamp(): string {
  const d = new Date();
  return d.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

let logCounter = 0;

// ── Component ─────────────────────────────────
export default function DashboardPage() {
  const [tab, setTab] = useState("dashboard");
  const [phase, setPhase] = useState<Phase>("idle");
  const [services, setServices] = useState<ServiceHealth>(DEFAULT_SERVICES);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [analysis, setAnalysis] = useState("");
  const [stakeholderMessage, setStakeholderMessage] = useState("");
  const [assignedIds, setAssignedIds] = useState<string[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    null
  );
  const [slackNotified, setSlackNotified] = useState<
    "idle" | "loading" | "sent" | "skipped"
  >("idle");
  const [timelineEntries, setTimelineEntries] = useState<TimelineEntry[]>([]);
  const [jiraKey, setJiraKey] = useState<string | null>(null);
  const [jiraLoading, setJiraLoading] = useState(false);
  const [glitch, setGlitch] = useState(false);
  const [metrics, setMetrics] = useState({
    errorRate: 0.2,
    latency: 45,
    rps: 2840,
    uptime: 99.99,
  });
  const [incidentStartTime, setIncidentStartTime] = useState<number | null>(
    null
  );
  const [liveLogs, setLiveLogs] = useState<LogEntry[]>([]);
  const [isLive, setIsLive] = useState(false);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [dismissedBanners, setDismissedBanners] = useState<Set<string>>(new Set());
  const [splitPercent, setSplitPercent] = useState(50);
  const [logHeight, setLogHeight] = useState(340);

  const logTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const incidentIdRef = useRef<string>("");
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<'split' | 'log' | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  // Always-current team ref so callbacks never have stale team data
  const teamRef = useRef<TeamMember[]>([]);
  useEffect(() => { teamRef.current = team; }, [team]);
  // Skip one poll cycle after an update to prevent stale data overwriting optimistic updates
  const skipPollRef = useRef(false);
  // Refs so callbacks can call functions declared later without forward-reference errors
  const startAnalysisRef = useRef<((incId: string, services: string[]) => void) | null>(null);
  const finishAnalysisRef = useRef<((incId: string, analysis: string, services: string[]) => void) | null>(null);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      if (draggingRef.current === 'split' && splitContainerRef.current) {
        const rect = splitContainerRef.current.getBoundingClientRect();
        const pct = Math.max(25, Math.min(75, ((e.clientX - rect.left) / rect.width) * 100));
        setSplitPercent(pct);
      }
      if (draggingRef.current === 'log') {
        setLogHeight((prev) => Math.max(120, Math.min(700, prev - e.movementY)));
      }
    };
    const onUp = () => { draggingRef.current = null; document.body.style.cursor = ''; document.body.style.userSelect = ''; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, []);

  // Store access token + seed DB + fetch initial data
  useEffect(() => {
    import('@/lib/supabase').then(({ supabase }) => {
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        const token = session?.access_token ?? null;
        accessTokenRef.current = token;
        if (!token) return;

        const authHeader = { Authorization: `Bearer ${token}` };

        // Seed demo data on first login (idempotent — skips if already seeded)
        try {
          await fetch('/api/seed', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader } });
        } catch { /* ignore */ }

        // Immediately fetch fresh data after seed
        try {
          const [incRes, teamRes] = await Promise.all([
            fetch('/api/incidents', { headers: authHeader }),
            fetch('/api/team',      { headers: authHeader }),
          ]);
          const [incData, teamData] = await Promise.all([incRes.json(), teamRes.json()]);
          if (Array.isArray(incData)  && incData.length  > 0) setIncidents(incData);
          if (Array.isArray(teamData) && teamData.length > 0) setTeam(teamData);
        } catch { /* polling will retry */ }
      });
      supabase.auth.onAuthStateChange((_event, session) => {
        accessTokenRef.current = session?.access_token ?? null;
      });
    });
  }, []);

  const authHeaders = (): Record<string, string> => {
    const token = accessTokenRef.current;
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  // Listen for live events via polling (for demo simplicity)
  useEffect(() => {
    if (liveLogs.length > 0) {
      setLogs((prev) => {
        const existingIds = new Set(prev.map((l) => l.id));
        const deduplicated = liveLogs.filter((l) => !existingIds.has(l.id));
        return deduplicated.length > 0 ? [...prev, ...deduplicated] : prev;
      });
      setLiveLogs([]);
      setIsLive(true);
    }
  }, [liveLogs]);

  // Poll Supabase for live ingest events (from connected apps like Intello)
  // Initialize to "now" so we only receive events that arrive after page load,
  // not the historical seeded events that were already in the DB.
  const lastEventTimestampRef = useRef<string>(new Date().toISOString());
  useEffect(() => {
    const poll = async () => {
      try {
        const url = `/api/events?since=${encodeURIComponent(lastEventTimestampRef.current)}`;
        const res = await fetch(url);
        if (!res.ok) return;
        const events: Array<{
          id: string;
          service_slug: string;
          level: string;
          message: string;
          created_at: string;
        }> = await res.json();
        if (events.length > 0) {
          lastEventTimestampRef.current = events[events.length - 1].created_at;
          setLiveLogs(
            events.map((e) => ({
              id: e.id,
              timestamp: new Date(e.created_at).toLocaleTimeString('en-US', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
              level: (e.level as LogEntry['level']) || 'INFO',
              service: e.service_slug,
              message: e.message,
              source: 'live' as const,
            }))
          );
        }
      } catch {
        // silently ignore poll failures
      }
    };

    // Initial poll
    poll();
    const interval = setInterval(poll, 4000);
    return () => clearInterval(interval);
  }, []);

  // ── Incidents: fetch real ones from Supabase, merge with seed, update topology ────────
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  useEffect(() => {
    const fetchIncidents = async () => {
      if (skipPollRef.current) { skipPollRef.current = false; return; }
      try {
        const res = await fetch('/api/incidents', { headers: authHeaders() });
        if (!res.ok) return;
        const data: Incident[] = await res.json();
        if (data.length === 0) return;

        setIncidents((prev) => {
          const existingIds = new Set(prev.map((i) => i.id));
          const newOnes = data.filter((i) => !existingIds.has(i.id));
          // Update status of existing real incidents (e.g. resolved)
          const updated = prev.map((inc) => {
            const fresh = data.find((d) => d.id === inc.id);
            return fresh ? { ...inc, ...fresh } : inc;
          });
          if (newOnes.length === 0) return updated;
          return [...newOnes, ...updated];
        });

        // Only update topology/metrics when demo is idle (don't override simulation)
        if (phaseRef.current !== 'idle') return;

        const active = data.filter((i) => i.status === 'triggered');
        if (active.length > 0) {
          // Degrade services based on affected_services in real incidents
          const newServices = { ...DEFAULT_SERVICES };
          for (const inc of active) {
            const health = inc.severity === 'P0' ? 5 : inc.severity === 'P1' ? 40 : 65;
            for (const svc of inc.affected_services) {
              const key = slugToTopologyKey(svc);
              if (key) (newServices as Record<string, number>)[key] = Math.min((newServices as Record<string, number>)[key], health);
            }
          }
          setServices(newServices);
          const hasP0 = active.some((i) => i.severity === 'P0');
          const hasP1 = active.some((i) => i.severity === 'P1');
          if (hasP0) setMetrics({ errorRate: 28, latency: 1840, rps: 1100, uptime: 97.5 });
          else if (hasP1) setMetrics({ errorRate: 8, latency: 520, rps: 2100, uptime: 99.2 });
        } else {
          // All real incidents resolved — restore defaults
          setServices(DEFAULT_SERVICES);
          setMetrics({ errorRate: 0.2, latency: 45, rps: 2840, uptime: 99.99 });
        }
      } catch {
        // keep seed data
      }
    };
    fetchIncidents();
    const interval = setInterval(fetchIncidents, 8000);
    return () => clearInterval(interval);
  }, []);

  // ── Team: fetch from Supabase on mount ────────
  useEffect(() => {
    setTeamLoading(true);
    fetch("/api/team", { headers: authHeaders() })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) setTeam(data);
      })
      .catch(() => {
        /* use seed data */
      })
      .finally(() => setTeamLoading(false));
  }, []);

  const handleAddMember = useCallback(
    async (m: Omit<TeamMember, "id" | "avatar">) => {
      // Optimistic: show immediately with temp id
      const tempId = `temp-${Date.now()}`;
      const avatar = m.name
        .trim()
        .split(/\s+/)
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
      setTeam((prev) => [...prev, { ...m, id: tempId, avatar }]);
      try {
        const res = await fetch("/api/team", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify(m),
        });
        const created = await res.json();
        // Replace temp entry with real DB record if available
        if (created.id)
          setTeam((prev) => prev.map((x) => (x.id === tempId ? created : x)));
      } catch {
        /* keep optimistic entry */
      }
    },
    []
  );

  const handleUpdateMember = useCallback(
    async (id: string, fields: Partial<TeamMember>) => {
      // Optimistic: apply immediately
      setTeam((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...fields } : m))
      );
      try {
        await fetch("/api/team", {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({ id, ...fields }),
        });
      } catch {
        /* keep optimistic update */
      }
    },
    []
  );

  const handleDeleteMember = useCallback(async (id: string) => {
    setTeam((prev) => prev.filter((m) => m.id !== id));
    try {
      await fetch("/api/team", {
        method: "DELETE",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id }),
      });
    } catch {
      /* already removed from UI */
    }
  }, []);

  const handleUpdateIncidentData = useCallback(
    async (id: string, fields: Partial<Incident>) => {
      // Skip next poll cycle so stale GET doesn't overwrite this update
      skipPollRef.current = true;
      // Save snapshot for rollback
      let snapshot: Incident | undefined;
      setIncidents((prev) => {
        snapshot = prev.find((inc) => inc.id === id);
        return prev.map((inc) => (inc.id === id ? { ...inc, ...fields } : inc));
      });
      // Persist to DB
      try {
        const res = await fetch('/api/incidents', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', ...authHeaders() },
          body: JSON.stringify({ id, ...fields }),
        });
        if (!res.ok && snapshot) {
          // Revert optimistic update
          setIncidents((prev) =>
            prev.map((inc) => (inc.id === id ? snapshot! : inc))
          );
        }
      } catch {
        if (snapshot) {
          setIncidents((prev) =>
            prev.map((inc) => (inc.id === id ? snapshot! : inc))
          );
        }
      }
    },
    []
  );

  const handleDeleteIncident = useCallback(async (id: string) => {
    setIncidents((prev) => prev.filter((inc) => inc.id !== id));
    try {
      await fetch('/api/incidents', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ id }),
      });
    } catch { /* already removed from UI */ }
  }, []);

  const handleBulkDeleteIncidents = useCallback(async (ids: string[]) => {
    setIncidents((prev) => prev.filter((inc) => !ids.includes(inc.id)));
    try {
      await fetch('/api/incidents', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ ids }),
      });
    } catch { /* already removed from UI */ }
  }, []);

  // ── Slack notification ───────────────────────
  const notifySlack = useCallback(
    async (
      type: "incident" | "resolved",
      opts: {
        incident?: {
          title: string;
          severity: string;
          affected_services: string[];
        };
        analysis?: string;
        assignedTeam?: TeamMember[];
        jiraKey?: string | null;
        duration?: string;
      }
    ) => {
      setSlackNotified("loading");
      try {
        const res = await fetch("/api/slack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type,
            appUrl: `${window.location.origin}/dashboard`,
            ...opts,
          }),
        });
        const data = await res.json();
        setSlackNotified(data.skipped ? "skipped" : "sent");
      } catch {
        setSlackNotified("skipped");
      }
    },
    []
  );

  // ── Trigger P0 Incident ──────────────────────
  const triggerIncident = useCallback(() => {
    setPhase("incident");
    setGlitch(true);
    setTab("warroom");
    setIncidentStartTime(Date.now());
    setJiraKey(null);
    setSlackNotified("idle");

    setTimeout(() => setGlitch(false), 600);

    // Degrade services
    setServices(DEGRADED_SERVICES);
    setMetrics({ errorRate: 34, latency: 2340, rps: 1240, uptime: 97.2 });

    // Create incident
    const incId = crypto.randomUUID();
    incidentIdRef.current = incId;
    const inc: Incident = {
      id: incId,
      title: "Payments Cascade Failure — Stripe API Timeout",
      severity: "P0",
      status: "triggered",
      root_cause: null,
      ai_analysis: null,
      affected_services: DEMO_AFFECTED_SERVICES,
      jira_key: null,
      assigned_to: [],
      resolved_at: null,
      created_at: new Date().toISOString(),
      event_logs: INCIDENT_LOGS.map(
        (l) => `[${l.level}] ${l.service}: ${l.message}`
      ),
    };
    setIncidents((prev) => [inc, ...prev]);
    setSelectedIncidentId(incId);

    // Timeline: Detected
    setTimelineEntries([
      {
        id: crypto.randomUUID(),
        event: "Incident Detected",
        detail: `P0 — Payments cascade failure across ${DEMO_AFFECTED_SERVICES.length} services`,
        type: "detected",
        actor: "War Room AI",
        created_at: new Date().toISOString(),
      },
    ]);

    // Stream logs then kick off AI analysis
    let logIdx = 0;
    logTimerRef.current = setInterval(() => {
      if (logIdx >= INCIDENT_LOGS.length) {
        if (logTimerRef.current) clearInterval(logTimerRef.current);
        startAnalysisRef.current?.(incId, DEMO_AFFECTED_SERVICES);
        return;
      }
      const entry = INCIDENT_LOGS[logIdx];
      setLogs((prev) => [
        ...prev,
        {
          id: `log-${++logCounter}`,
          timestamp: makeTimestamp(),
          level: entry.level,
          service: entry.service,
          message: entry.message,
          source: "simulated",
        },
      ]);
      logIdx++;
    }, 380);
  }, []);

  // ── AI Analysis ──────────────────────────────
  const startAnalysis = useCallback(
    async (incId: string, affectedServices: string[]) => {
      setPhase("analyzing");

      setTimelineEntries((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          event: "AI Analysis Started",
          detail: `Scanning ${affectedServices.length} affected services`,
          type: "analysis",
          actor: "Claude AI",
          created_at: new Date().toISOString(),
        },
      ]);

      try {
        const response = await fetch("/api/ai/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            incident: {
              title: "Payments Cascade Failure — Stripe API Timeout",
              severity: "P0",
              affected_services: affectedServices,
            },
            logs: INCIDENT_LOGS.map(
              (l) => `[${l.level}] ${l.service}: ${l.message}`
            ).join("\n"),
            team: teamRef.current
              .map(
                (t: TeamMember) =>
                  `${t.name} (@${t.handle}) — owns ${t.owns.join(", ")}`
              )
              .join("\n"),
          }),
        });

        if (!response.ok) throw new Error("Analysis failed");

        const reader = response.body?.getReader();
        const decoder = new TextDecoder();
        let fullAnalysis = "";

        if (reader) {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value);
            for (const line of chunk.split("\n")) {
              if (line.startsWith("data: ")) {
                const data = line.slice(6);
                if (data === "[DONE]") break;
                try {
                  const parsed = JSON.parse(data);
                  if (parsed.text) {
                    fullAnalysis += parsed.text;
                    setAnalysis(fullAnalysis);
                  }
                } catch {
                  // skip invalid JSON
                }
              }
            }
          }
        }

        finishAnalysisRef.current?.(incId, fullAnalysis, affectedServices);
      } catch {
        // Fallback typewriter mock if API fails
        const teamLines = teamRef.current
          .filter((m) => m.owns.some((s) => affectedServices.includes(s)))
          .map((m) => `  → ${m.name} (${m.owns.filter((s) => affectedServices.includes(s)).join(", ")})`)
          .join("\n") || "  → No matching team members — assign manually";

        const mockAnalysis = `◈ SCANNING ${affectedServices.length} AFFECTED SERVICES...

✦ ROOT CAUSE IDENTIFIED ─────────────────
  Stripe API endpoint unreachable — connection refused on payments-svc

✦ CASCADE CHAIN ─────────────────────────
  Stripe API timeout (30s)
  → Payments service circuit breaker OPEN
  → Transaction deadlocks in PostgreSQL
  → Retry storm across gateway + auth
  → SLO breach — error rate 34%

✦ IMPACT ────────────────────────────────
  ⚠  ~12,000 users affected
  ⚠  ~$340/min estimated revenue impact
  ⚠  SLO breach in T-4 minutes

✦ RECOMMENDED ACTIONS ───────────────────
  [1] Enable payments fallback processor immediately
  [2] Kill deadlocked transactions and reset connection pool
  [3] Clear Redis cache for stale payment tokens

✦ AUTO-ASSIGNED ─────────────────────────
${teamLines}`;

        let i = 0;
        const typeTimer = setInterval(() => {
          if (i >= mockAnalysis.length) {
            clearInterval(typeTimer);
            finishAnalysisRef.current?.(incId, mockAnalysis, affectedServices);
            return;
          }
          setAnalysis((prev) => prev + mockAnalysis.slice(i, i + 3));
          i += 3;
        }, 15);
      }
    },
    []
  );
  // Keep refs current after each render
  useEffect(() => { startAnalysisRef.current = startAnalysis; }, [startAnalysis]);

  const finishAnalysis = useCallback(
    (incId: string, fullAnalysis: string, affectedServices: string[]) => {
      setPhase("ready");

      // ── Auto-assign: match team members who own any affected service ──
      const autoAssigned = teamRef.current.filter((m) =>
        m.owns.some((svc) => affectedServices.includes(svc))
      );
      const autoIds = autoAssigned.map((m) => m.id);
      setAssignedIds(autoIds);

      // ── Build stakeholder comms draft from real data ──────────────────
      const demoIncident = {
        title: "Payments Cascade Failure — Stripe API Timeout",
        severity: "P0",
      };
      const generatedMsg = buildStakeholderMessage(
        demoIncident.title,
        demoIncident.severity,
        affectedServices,
        autoAssigned
      );
      setStakeholderMessage(generatedMsg);

      // ── Update incident record ────────────────────────────────────────
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.id === incId
            ? {
                ...inc,
                status: "investigating",
                ai_analysis: fullAnalysis,
                root_cause: "See AI analysis",
                assigned_to: autoIds,
                stakeholder_message: generatedMsg,
              }
            : inc
        )
      );

      // ── Slack notification ────────────────────────────────────────────
      notifySlack("incident", {
        incident: {
          title: demoIncident.title,
          severity: demoIncident.severity,
          affected_services: affectedServices,
        },
        analysis: fullAnalysis,
        assignedTeam: autoAssigned,
        jiraKey: null,
      });

      // ── Timeline ──────────────────────────────────────────────────────
      const assignDetail =
        autoAssigned.length > 0
          ? autoAssigned
              .map(
                (m) =>
                  `${m.name} (${m.owns
                    .filter((s) => affectedServices.includes(s))
                    .join(", ")})`
              )
              .join(" + ")
          : "No matching team members — assign manually";
      setTimelineEntries((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          event: "AI Analysis Complete",
          detail: "Root cause identified across affected services",
          type: "analysis",
          actor: "Claude AI",
          created_at: new Date().toISOString(),
        },
        {
          id: crypto.randomUUID(),
          event: "Team Auto-Assigned",
          detail: assignDetail,
          type: "assigned",
          actor: "War Room AI",
          created_at: new Date().toISOString(),
        },
      ]);
    },
    [notifySlack]
  );
  useEffect(() => { finishAnalysisRef.current = finishAnalysis; }, [finishAnalysis]);

  // ── Mark Resolved (demo simulation only) ─────
  const deployFix = useCallback(() => {
    setPhase("resolved");
    setAssignedIds([]);
    setServices(DEFAULT_SERVICES);
    setMetrics({ errorRate: 0.3, latency: 48, rps: 2780, uptime: 99.97 });

    const duration = incidentStartTime
      ? Math.round((Date.now() - incidentStartTime) / 1000)
      : 138;
    const mins = Math.floor(duration / 60);
    const secs = duration % 60;
    const durationStr = `${mins}m ${secs}s`;

    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === incidentIdRef.current
          ? { ...inc, status: "resolved", resolved_at: new Date().toISOString(), duration_seconds: duration }
          : inc
      )
    );

    notifySlack("resolved", { duration: durationStr });

    setTimelineEntries((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        event: "Incident Resolved",
        detail: `Demo simulation closed — duration: ${mins}m ${secs}s`,
        type: "resolved",
        actor: "System",
        created_at: new Date().toISOString(),
      },
    ]);
  }, [incidentStartTime, notifySlack]);

  // ── Create Jira ──────────────────────────────
  const createJira = useCallback(async () => {
    setJiraLoading(true);
    try {
      const logLines = INCIDENT_LOGS.map(
        (l) => `[${l.level}] ${l.service}: ${l.message}`
      ).join("\n");
      const res = await fetch("/api/jira", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: "P0: Payments Cascade Failure — Stripe API Timeout",
          description: analysis || "Incident under investigation",
          affectedServices: [
            "payments",
            "stripe",
            "db",
            "gateway",
            "auth",
            "cache",
          ],
          eventLogs: logLines,
          stakeholderMessage: stakeholderMessage,
        }),
      });
      const data = await res.json();
      setJiraKey(data.key);

      // Update incident
      setIncidents((prev) =>
        prev.map((inc) =>
          inc.id === incidentIdRef.current
            ? { ...inc, jira_key: data.key }
            : inc
        )
      );

      // Timeline
      setTimelineEntries((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          event: "Jira Ticket Created",
          detail: `${data.key} — P0: Payments Cascade Failure`,
          type: "jira",
          actor: "War Room AI",
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {
      // Mock fallback
      const key = `WAR-${Math.floor(Math.random() * 900) + 100}`;
      setJiraKey(key);
    } finally {
      setJiraLoading(false);
    }
  }, [analysis, stakeholderMessage]);

  // ── Diagnose a real (non-demo) incident with AI ─────────────
  const [analyzingIncidentId, setAnalyzingIncidentId] = useState<string | null>(null);

  const handleAnalyzeIncident = useCallback(async (incId: string) => {
    const inc = incidents.find((i) => i.id === incId);
    if (!inc) return;
    setAnalyzingIncidentId(incId);
    try {
      const logLines = (inc.event_logs || []).join("\n");
      const teamContext = team.map((t) => `${t.name} (@${t.handle}) — owns ${t.owns.join(", ")}`).join("\n");
      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incident: { title: inc.title, severity: inc.severity, affected_services: inc.affected_services },
          logs: logLines,
          team: teamContext,
        }),
      });
      if (!response.ok) throw new Error("Analysis failed");
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullAnalysis = "";
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value);
          for (const line of chunk.split("\n")) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") break;
              try {
                const parsed = JSON.parse(data);
                if (parsed.text) {
                  fullAnalysis += parsed.text;
                  // Live-update the incident's ai_analysis in state as stream arrives
                  setIncidents((prev) =>
                    prev.map((i) => i.id === incId ? { ...i, ai_analysis: fullAnalysis, status: i.status === "triggered" ? "investigating" : i.status } : i)
                  );
                }
              } catch { /* skip */ }
            }
          }
        }
      }
      // Persist to DB
      await fetch("/api/incidents", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id: incId, ai_analysis: fullAnalysis, status: "investigating" }),
      });
    } catch {
      // Fallback — update status at least
      setIncidents((prev) =>
        prev.map((i) => i.id === incId ? { ...i, ai_analysis: "Analysis unavailable — check your Anthropic API key.", status: "investigating" } : i)
      );
    } finally {
      setAnalyzingIncidentId(null);
    }
  }, [incidents, team]);

  // ── Self-assign a team member to the active incident ─────────────────
  const handleSelfAssign = useCallback((memberId: string) => {
    // Determine the active incident: demo or first triggered real incident
    const activeInc =
      (phase === 'incident' || phase === 'analyzing' || phase === 'ready')
        ? incidents.find(i => i.id === incidentIdRef.current)
        : incidents.find(i => i.status === 'triggered' || i.status === 'investigating') ?? null;
    if (!activeInc) return;

    const newAssigned = Array.from(new Set([...(activeInc.assigned_to || []), memberId]));

    // Update local state
    if (activeInc.id === incidentIdRef.current) {
      setAssignedIds(newAssigned);
    }
    handleUpdateIncidentData(activeInc.id, { assigned_to: newAssigned });
  }, [phase, incidents, handleUpdateIncidentData]);

  // ── Reset ────────────────────────────────────
  const resetAll = useCallback(() => {
    setPhase("idle");
    setServices(DEFAULT_SERVICES);
    setLogs([]);
    setAnalysis("");
    setStakeholderMessage("");
    setAssignedIds([]);
    setJiraKey(null);
    setSlackNotified("idle");
    setMetrics({ errorRate: 0.2, latency: 45, rps: 2840, uptime: 99.99 });
    setIncidentStartTime(null);
    if (logTimerRef.current) clearInterval(logTimerRef.current);
  }, []);

  const hasActiveIncident =
    phase === "incident" ||
    phase === "analyzing" ||
    phase === "ready" ||
    phase === "deploying";

  // Compute duration display
  const getDuration = () => {
    if (!incidentStartTime) return "0m 0s";
    const dur = Math.round((Date.now() - incidentStartTime) / 1000);
    return `${Math.floor(dur / 60)}m ${dur % 60}s`;
  };

  return (
    <div className={glitch ? "wr-glitch" : ""} style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Nav
        activeTab={tab}
        onTabChange={setTab}
        hasActiveIncident={hasActiveIncident}
        activeCount={incidents.filter(i => i.status !== 'resolved').length}
      />

      <main style={{ flex: 1, overflowY: 'auto', padding: "20px 24px" }}>
        {/* ── WAR ROOM TAB ─────────────────── */}
        {tab === "warroom" && (
          <div>
            {/* Active incident context from DB */}
            {phase === 'idle' && (() => {
              const contextInc = selectedIncidentId
                ? incidents.find(i => i.id === selectedIncidentId)
                : incidents.find(i => i.status === 'triggered' || i.status === 'investigating')
                  ?? incidents[0];
              if (!contextInc) return null;
              const sevColor = contextInc.severity === 'P0' ? 'var(--accent-red)' : contextInc.severity === 'P1' ? 'var(--accent-amber)' : '#60a5fa';
              const stColor = contextInc.status === 'resolved' ? 'var(--accent-green)' : contextInc.status === 'investigating' ? 'var(--accent-amber)' : 'var(--accent-red)';
              return (
                <div className="wr-panel" style={{ padding: '14px 16px', marginBottom: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: contextInc.ai_analysis ? 12 : 0 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: stColor, flexShrink: 0 }}
                      className={contextInc.status !== 'resolved' ? 'wr-dot-pulse' : ''} />
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 700, color: sevColor }}>{contextInc.severity}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{contextInc.title}</span>
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: stColor, background: `${stColor}18`, padding: '2px 8px', borderRadius: 3, marginLeft: 'auto' }}>
                      {contextInc.status.toUpperCase()}
                    </span>
                    {incidents.length > 1 && (
                      <select
                        value={contextInc.id}
                        onChange={e => setSelectedIncidentId(e.target.value)}
                        style={{
                          background: 'rgba(4,5,15,0.6)', border: '1px solid var(--border-default)', borderRadius: 3,
                          color: 'var(--text-muted)', padding: '3px 6px', fontFamily: 'var(--font-jetbrains-mono), monospace',
                          fontSize: 9, outline: 'none', cursor: 'pointer', maxWidth: 180,
                        }}
                      >
                        {incidents.map(i => <option key={i.id} value={i.id}>{i.severity}: {i.title.slice(0, 35)}</option>)}
                      </select>
                    )}
                  </div>
                  {contextInc.ai_analysis && (
                    <div>
                      <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1.5, marginBottom: 6 }}>
                        AI ROOT CAUSE ANALYSIS
                      </div>
                      <pre style={{
                        fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace',
                        color: 'var(--text-secondary)', lineHeight: 1.7,
                        whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                        background: 'rgba(4,5,15,0.5)', padding: 10, borderRadius: 3,
                        border: '1px solid var(--border-default)',
                        maxHeight: 220, overflowY: 'auto', margin: 0,
                      }}>
                        {contextInc.ai_analysis}
                      </pre>
                    </div>
                  )}
                  {!contextInc.ai_analysis && contextInc.status !== 'resolved' && (
                    <button className="wr-btn wr-btn--primary" onClick={() => handleAnalyzeIncident(contextInc.id)}
                      disabled={analyzingIncidentId === contextInc.id}
                      style={{ fontSize: 11, padding: '8px 16px', marginTop: 8 }}>
                      {analyzingIncidentId === contextInc.id ? '\u25C8 Analyzing\u2026' : '\u25C8 Diagnose with AI'}
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Real incident banners from connected apps */}
            {incidents
              .filter((i) => i.id !== "seed-incident-001" && i.id !== incidentIdRef.current && i.status === "triggered" && !dismissedBanners.has(i.id))
              .map((inc) => (
                <div
                  key={inc.id}
                  className="wr-panel wr-panel--alert wr-alert-flash"
                  style={{ padding: "10px 16px", marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between" }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="wr-badge-blink" style={{ color: "var(--accent-red)", fontSize: 14 }}>▲</span>
                    <span style={{ fontSize: 11, fontFamily: "var(--font-jetbrains-mono), monospace", fontWeight: 600, color: inc.severity === "P0" ? "var(--accent-red)" : "var(--accent-amber)" }}>
                      {inc.severity} — LIVE
                    </span>
                    <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{inc.title}</span>
                    <span style={{ fontSize: 10, fontFamily: "var(--font-jetbrains-mono), monospace", color: "var(--text-dim)" }}>
                      via {inc.affected_services?.[0]}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      className="wr-btn wr-btn--primary"
                      style={{ fontSize: 10, padding: "4px 10px" }}
                      onClick={() => {
                        setDismissedBanners((prev) => new Set([...prev, inc.id]));
                        setSelectedIncidentId(inc.id);
                        setTab("history");
                      }}
                    >
                      VIEW + ANALYZE →
                    </button>
                    <button
                      onClick={() => setDismissedBanners((prev) => new Set([...prev, inc.id]))}
                      style={{ background: "none", border: "none", color: "var(--text-dim)", fontSize: 16, cursor: "pointer", lineHeight: 1, padding: "0 4px" }}
                      title="Dismiss"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}

            {/* Demo simulation banner */}
            {hasActiveIncident && (
              <div
                className="wr-panel wr-panel--alert wr-alert-flash"
                style={{
                  padding: "10px 16px",
                  marginBottom: 14,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    className="wr-badge-blink"
                    style={{ color: "var(--accent-red)", fontSize: 14 }}
                  >
                    ▲
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--accent-red)",
                    }}
                  >
                    DEMO — P0 SIMULATION ACTIVE
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      color: "var(--text-secondary)",
                      marginLeft: 8,
                    }}
                  >
                    Payments Cascade Failure (scripted demo)
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {slackNotified === "sent" && (
                    <span
                      style={{
                        fontSize: 10,
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        color: "var(--accent-green)",
                        background: "rgba(52,211,153,0.08)",
                        border: "1px solid rgba(52,211,153,0.2)",
                        padding: "3px 8px",
                        borderRadius: 2,
                      }}
                    >
                      ✓ Slack notified
                    </span>
                  )}
                  {slackNotified === "loading" && (
                    <span
                      style={{
                        fontSize: 10,
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        color: "var(--text-muted)",
                      }}
                    >
                      Notifying Slack...
                    </span>
                  )}
                  {jiraKey && (
                    <span
                      style={{
                        fontSize: 10,
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        color: "var(--accent-indigo)",
                        background: "rgba(99,102,241,0.1)",
                        padding: "3px 8px",
                        borderRadius: 2,
                      }}
                    >
                      {jiraKey}
                    </span>
                  )}
                  <span
                    style={{
                      fontSize: 10,
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                      color: "var(--text-muted)",
                    }}
                  >
                    {getDuration()}
                  </span>
                </div>
              </div>
            )}

            {/* Resolved banner */}
            {phase === "resolved" && (
              <div
                className="wr-panel"
                style={{
                  padding: "10px 16px",
                  marginBottom: 14,
                  borderColor: "rgba(52,211,153,0.3)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ color: "var(--accent-green)", fontSize: 14 }}>
                    ✓
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--accent-green)",
                    }}
                  >
                    DEMO RESOLVED
                  </span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    — Duration: {getDuration()}
                  </span>
                </div>
                {slackNotified === "sent" && (
                  <span
                    style={{
                      fontSize: 10,
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                      color: "var(--accent-green)",
                      background: "rgba(52,211,153,0.08)",
                      border: "1px solid rgba(52,211,153,0.2)",
                      padding: "3px 8px",
                      borderRadius: 2,
                    }}
                  >
                    ✓ Slack notified
                  </span>
                )}
              </div>
            )}

            {/* 2-column resizable split */}
            <div
              ref={splitContainerRef}
              style={{ display: "flex", gap: 0, marginBottom: 14, alignItems: "stretch" }}
            >
              {/* Left: Topology */}
              <div className="wr-panel" style={{ padding: 14, width: `${splitPercent}%`, flexShrink: 0, minWidth: 0 }}>
                <div style={{ fontSize: 11, fontFamily: "var(--font-jetbrains-mono), monospace", fontWeight: 600, letterSpacing: 1.5, color: "var(--text-secondary)", marginBottom: 8 }}>
                  SERVICE TOPOLOGY
                </div>
                <ServiceTopology services={services} />
              </div>

              {/* Drag handle */}
              <div
                onMouseDown={() => { draggingRef.current = 'split'; document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none'; }}
                style={{ width: 8, flexShrink: 0, cursor: 'col-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', position: 'relative', margin: '0 3px' }}
                title="Drag to resize"
              >
                <div style={{ width: 2, height: '60%', minHeight: 40, background: 'var(--border-default)', borderRadius: 2, transition: 'background 0.15s' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--accent-indigo)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'var(--border-default)')}
                />
              </div>

              {/* Right: AI Commander + Team */}
              <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, minWidth: 0 }}>
                <AICommander
                  phase={phase}
                  analysis={analysis}
                  stakeholderMessage={stakeholderMessage}
                  onStakeholderChange={setStakeholderMessage}
                  onTrigger={triggerIncident}
                  onDeploy={deployFix}
                  onReset={resetAll}
                  onCreateJira={createJira}
                  jiraKey={jiraKey}
                  jiraLoading={jiraLoading}
                />
                <TeamPanel members={team} assignedIds={assignedIds} compact />
              </div>
            </div>

            {/* Log stream with drag-to-resize handle on top */}
            <div style={{ position: 'relative' }}>
              <div
                onMouseDown={() => { draggingRef.current = 'log'; document.body.style.cursor = 'row-resize'; document.body.style.userSelect = 'none'; }}
                style={{ height: 8, cursor: 'row-resize', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 2 }}
                title="Drag to resize log panel"
              >
                <div style={{ width: '60%', height: 2, background: 'var(--border-default)', borderRadius: 2 }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'var(--accent-indigo)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'var(--border-default)')}
                />
              </div>
              <LogStream
                logs={logs}
                isLive={isLive}
                height={logHeight}
                activeIncidentTitle={
                  hasActiveIncident
                    ? incidents.find((i) => i.id === incidentIdRef.current)?.title ?? null
                    : null
                }
              />
            </div>
          </div>
        )}

        {/* ── DASHBOARD TAB ────────────────── */}
        {tab === "dashboard" && (
          <div>
            {/* Service Health Grid */}
            <section style={{ marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 600, letterSpacing: 2, color: 'var(--text-muted)' }}>
                  SERVICE HEALTH
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                {[
                  { name: 'API Gateway', slug: 'gateway', icon: '◎' },
                  { name: 'Auth Service', slug: 'auth', icon: '◈' },
                  { name: 'Payments', slug: 'payments', icon: '⊡' },
                  { name: 'Database', slug: 'db', icon: '▦' },
                  { name: 'Cache / Redis', slug: 'cache', icon: '⊞' },
                  { name: 'Stripe', slug: 'stripe', icon: '⊠' },
                  { name: 'Users', slug: 'users', icon: '⊙' },
                  { name: 'Notifications', slug: 'notifs', icon: '⊛' },
                ].map(svc => {
                  const health = services[svc.slug as keyof ServiceHealth] ?? 100;
                  const status = health >= 80 ? 'healthy' : health >= 50 ? 'degraded' : 'down';
                  const color = status === 'healthy' ? 'var(--accent-green)' : status === 'degraded' ? 'var(--accent-amber)' : 'var(--accent-red)';
                  const label = status === 'healthy' ? 'Healthy' : status === 'degraded' ? 'Degraded' : 'Down';
                  return (
                    <div key={svc.slug} className="wr-panel" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                        background: `${color}18`, border: `1px solid ${color}40`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 16, color: color,
                      }}>{svc.icon}</div>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 3 }}>{svc.name}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ width: 5, height: 5, borderRadius: '50%', background: color, display: 'inline-block' }}
                            className={status !== 'healthy' ? 'wr-dot-pulse' : ''} />
                          <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color }}>{label}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Stats Row */}
            <section style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
              {(() => {
                const activeInc = incidents.filter(i => i.status !== 'resolved');
                const resolvedInc = incidents.filter(i => i.status === 'resolved' && i.duration_seconds);
                const mttr = resolvedInc.length ? Math.round(resolvedInc.reduce((s, i) => s + (i.duration_seconds || 0), 0) / resolvedInc.length / 60) : 0;
                const highPri = activeInc.filter(i => i.severity === 'P0' || i.severity === 'P1').length;
                return [
                  { label: 'ACTIVE INCIDENTS', value: String(activeInc.length), color: activeInc.length > 0 ? 'var(--accent-red)' : 'var(--accent-green)' },
                  { label: 'AVG RESOLUTION', value: mttr > 0 ? `${mttr}m` : '\u2014', color: 'var(--accent-green)' },
                  { label: 'HIGH PRIORITY', value: String(highPri), color: highPri > 0 ? 'var(--accent-amber)' : 'var(--text-dim)' },
                  { label: 'SYSTEM UPTIME', value: `${metrics.uptime}%`, color: metrics.uptime < 99 ? 'var(--accent-amber)' : 'var(--accent-green)' },
                ].map(s => (
                  <div key={s.label} className="wr-panel" style={{ padding: '18px 20px' }}>
                    <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 2, marginBottom: 10 }}>{s.label}</div>
                    <div style={{ fontSize: 30, fontWeight: 700, fontFamily: 'var(--font-jetbrains-mono), monospace', color: s.color, lineHeight: 1 }}>{s.value}</div>
                  </div>
                ));
              })()}
            </section>

            {/* Active Incidents Table */}
            <section className="wr-panel" style={{ marginBottom: 20 }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-default)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Active Incidents</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => setTab("warroom")} style={{
                    fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace',
                    color: 'var(--accent-indigo-light)', textDecoration: 'none',
                    padding: '5px 13px', borderRadius: 4,
                    background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)',
                    cursor: 'pointer', transition: 'background 0.15s',
                  }}>
                    Open War Room
                  </button>
                  <button onClick={() => setTab("incidents")} style={{
                    fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace',
                    color: 'var(--text-muted)', padding: '5px 13px', borderRadius: 4,
                    background: 'transparent', border: '1px solid var(--border-default)',
                    cursor: 'pointer', transition: 'background 0.15s',
                  }}>
                    View All
                  </button>
                </div>
              </div>

              {/* Column headers */}
              <div style={{
                display: 'grid', gridTemplateColumns: '1fr 100px 70px 130px',
                padding: '8px 18px', borderBottom: '1px solid var(--border-default)',
                fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--text-dim)', letterSpacing: 1.5,
              }}>
                <span>INCIDENT</span><span>STATUS</span><span>PRIORITY</span><span>CREATED</span>
              </div>

              {/* Rows */}
              {incidents.filter(i => i.status !== 'resolved').length === 0 ? (
                <div style={{ padding: '44px 18px', textAlign: 'center' }}>
                  <div style={{ fontSize: 22, color: 'var(--accent-green)', marginBottom: 8 }}>&#10003;</div>
                  <div style={{ fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-green)', marginBottom: 4 }}>All Systems Operational</div>
                  <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>No active incidents</div>
                </div>
              ) : (
                incidents.filter(i => i.status !== 'resolved')
                  .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                  .map((inc, idx, arr) => {
                    const sc = inc.severity === 'P0' ? 'var(--accent-red)' : inc.severity === 'P1' ? 'var(--accent-amber)' : '#60a5fa';
                    const tc = inc.status === 'triggered' ? 'var(--accent-red)' : 'var(--accent-amber)';
                    return (
                      <div key={inc.id} onClick={() => { setSelectedIncidentId(inc.id); setTab("incidents"); }}
                        style={{
                          display: 'grid', gridTemplateColumns: '1fr 100px 70px 130px',
                          padding: '12px 18px', cursor: 'pointer', transition: 'background 0.12s',
                          borderBottom: idx < arr.length - 1 ? '1px solid var(--border-default)' : 'none',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.04)')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span className="wr-dot-pulse" style={{ width: 5, height: 5, borderRadius: '50%', background: tc, flexShrink: 0 }} />
                          <span style={{ fontSize: 13, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inc.title}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: tc, background: `${tc}18`, padding: '2px 8px', borderRadius: 3 }}>{inc.status.toUpperCase()}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <span style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 700, color: sc }}>{inc.severity}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>
                          {new Date(inc.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    );
                  })
              )}
            </section>

            {/* Recently Resolved */}
            <section className="wr-panel">
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-default)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>Recently Resolved</span>
                <button onClick={() => setTab("history")} style={{
                  fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace',
                  color: 'var(--text-muted)', padding: '5px 13px', borderRadius: 4,
                  background: 'transparent', border: '1px solid var(--border-default)',
                  cursor: 'pointer',
                }}>
                  View History
                </button>
              </div>
              {incidents.filter(i => i.status === 'resolved').slice(0, 5).map((inc, idx, arr) => {
                const sevColor = inc.severity === 'P0' ? 'var(--accent-red)' : inc.severity === 'P1' ? 'var(--accent-amber)' : 'var(--accent-indigo-light)';
                return (
                  <div key={inc.id} onClick={() => { setSelectedIncidentId(inc.id); setTab("incidents"); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 18px', cursor: 'pointer', transition: 'background 0.12s',
                      borderBottom: idx < arr.length - 1 ? '1px solid var(--border-default)' : 'none',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.04)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: sevColor, fontWeight: 700, width: 22, flexShrink: 0 }}>{inc.severity}</span>
                    <span style={{ fontSize: 12, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{inc.title}</span>
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-green)', flexShrink: 0 }}>RESOLVED</span>
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', flexShrink: 0 }}>
                      {inc.duration_seconds ? `${Math.round(inc.duration_seconds / 60)}m` : '\u2014'}
                    </span>
                  </div>
                );
              })}
              {incidents.filter(i => i.status === 'resolved').length === 0 && (
                <div style={{ padding: '30px 18px', textAlign: 'center', fontSize: 12, color: 'var(--text-dim)', fontFamily: 'var(--font-jetbrains-mono), monospace' }}>No resolved incidents</div>
              )}
            </section>
          </div>
        )}

        {/* ── INCIDENTS TAB ────────────────── */}
        {tab === "incidents" && (
          <IncidentList
            incidents={incidents}
            onSelect={(inc) => setSelectedIncidentId(inc.id)}
            selectedId={selectedIncidentId}
            onUpdate={handleUpdateIncidentData}
            onDelete={handleDeleteIncident}
            onCreateJira={async (incId) => {
              setJiraLoading(true);
              try {
                const inc = incidents.find((i) => i.id === incId);
                const res = await fetch("/api/jira", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    summary: inc ? `${inc.severity}: ${inc.title}` : "Incident",
                    description: inc?.ai_analysis || analysis || "Incident under investigation",
                    affectedServices: inc?.affected_services || [],
                  }),
                });
                const data = await res.json();
                setIncidents((prev) =>
                  prev.map((inc) =>
                    inc.id === incId ? { ...inc, jira_key: data.key } : inc
                  )
                );
              } catch {
                /* ignore */
              } finally {
                setJiraLoading(false);
              }
            }}
            jiraLoading={jiraLoading}
            onAnalyze={handleAnalyzeIncident}
            analyzingId={analyzingIncidentId}
          />
        )}

        {/* ── HISTORY TAB ──────────────────── */}
        {tab === "history" && (
          <IncidentHistory
            incidents={incidents}
            onUpdateIncident={handleUpdateIncidentData}
            onDeleteIncidents={handleBulkDeleteIncidents}
          />
        )}

        {/* ── TEAM TAB ─────────────────────── */}
        {tab === "team" && (
          <TeamManagement
            members={team}
            assignedIds={assignedIds}
            incidents={incidents}
            activeIncident={
              (phase === 'incident' || phase === 'analyzing' || phase === 'ready')
                ? incidents.find(i => i.id === incidentIdRef.current) ?? null
                : incidents.find(i => i.status === 'triggered' || i.status === 'investigating') ?? null
            }
            onAdd={handleAddMember}
            onUpdate={handleUpdateMember}
            onDelete={handleDeleteMember}
            onSelfAssign={handleSelfAssign}
            loading={teamLoading}
          />
        )}

        {/* ── TIMELINE TAB ─────────────────── */}
        {tab === "timeline" && (
          <Timeline
            incidents={incidents}
            team={team}
            liveEntries={timelineEntries}
            liveIncidentId={incidentIdRef.current || null}
          />
        )}
      </main>
    </div>
  );
}
