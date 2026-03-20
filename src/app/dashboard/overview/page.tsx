'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

interface Incident {
  id: string;
  title: string;
  severity: string;
  status: string;
  affected_services: string[];
  assigned_to: string[];
  created_at: string;
  duration_seconds?: number;
}

interface TeamMember {
  id: string;
  name: string;
  avatar: string;
}

const NAV_ITEMS = [
  { label: 'Dashboard', icon: '▣', href: '/dashboard/overview' },
  { label: 'Incidents',  icon: '⚑', href: '/dashboard' },
  { label: 'Timeline',   icon: '◷', href: '/dashboard' },
  { label: 'Team',       icon: '⊙', href: '/dashboard' },
];

const INTEGRATION_ITEMS = [
  { label: 'Slack', icon: '#',  href: '/dashboard/settings' },
  { label: 'Jira',  icon: '↗', href: '/dashboard/settings' },
];

const SERVICES = [
  { name: 'API Gateway',      slug: 'gateway', icon: '◎' },
  { name: 'Auth Service',     slug: 'auth',    icon: '◈' },
  { name: 'Primary DB',       slug: 'db',      icon: '▦' },
  { name: 'Compute Cluster',  slug: 'cache',   icon: '⊞' },
];

const HC = {
  healthy:  'var(--accent-green)',
  degraded: 'var(--accent-amber)',
  down:     'var(--accent-red)',
} as const;

const HL = {
  healthy:  'Healthy',
  degraded: 'Degraded',
  down:     'Down',
} as const;

type Health = keyof typeof HC;

export default function OverviewPage() {
  const tokenRef = useRef<string | null>(null);
  const [user, setUser]       = useState<{ name: string; email: string; initials: string } | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [team, setTeam]       = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);

  const authHeader = (): Record<string, string> =>
    tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {};

  const fetchData = useCallback(async () => {
    try {
      const h = { 'Content-Type': 'application/json', ...authHeader() };
      const [incRes, teamRes] = await Promise.all([
        fetch('/api/incidents', { headers: h }),
        fetch('/api/team',      { headers: h }),
      ]);
      if (incRes.ok)  setIncidents(await incRes.json());
      if (teamRes.ok) setTeam(await teamRes.json());
    } catch { /* keep current state */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      tokenRef.current = session?.access_token ?? null;
      const email  = session?.user?.email || '';
      const meta   = (session?.user?.user_metadata as Record<string, string>) || {};
      const name   = meta.full_name || meta.name || email.split('@')[0] || 'User';
      const initials = name.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase();
      setUser({ name, email, initials });
      fetchData();
    });
    const id = setInterval(fetchData, 10000);
    return () => clearInterval(id);
  }, [fetchData]);

  // ── Derived stats ─────────────────────────────────────────────────────────
  const active   = incidents.filter(i => i.status !== 'resolved');
  const resolved = incidents.filter(i => i.status === 'resolved' && i.duration_seconds);
  const mttr = resolved.length
    ? Math.round(resolved.reduce((s, i) => s + (i.duration_seconds || 0), 0) / resolved.length / 60)
    : 0;
  const highPri = active.filter(i => i.severity === 'P0' || i.severity === 'P1').length;

  const svcHealth = (slug: string): Health => {
    if (active.some(i => i.severity === 'P0' && (i.affected_services || []).includes(slug))) return 'down';
    if (active.some(i => (i.affected_services || []).includes(slug))) return 'degraded';
    return 'healthy';
  };

  const tableRows = [...active].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return (
    <div style={{ display: 'flex', height: '100vh', background: 'var(--bg-primary)', overflow: 'hidden' }}>

      {/* ── Sidebar ──────────────────────────────────────────────────────── */}
      <aside style={{
        width: 224,
        flexShrink: 0,
        background: 'rgba(6, 8, 22, 0.98)',
        borderRight: '1px solid var(--border-default)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}>
        {/* Logo */}
        <div style={{
          padding: '18px 20px',
          borderBottom: '1px solid var(--border-default)',
          display: 'flex',
          alignItems: 'center',
          gap: 9,
          flexShrink: 0,
        }}>
          <div style={{
            width: 8, height: 8, borderRadius: '50%',
            background: 'var(--accent-red)',
            filter: 'drop-shadow(0 0 5px var(--accent-red))',
            flexShrink: 0,
          }} />
          <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: 'var(--text-primary)' }}>
            WARROOM<span style={{ color: 'var(--accent-indigo)' }}>.ai</span>
          </span>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '10px 10px', overflowY: 'auto' }}>
          {NAV_ITEMS.map(item => {
            const active = item.href === '/dashboard/overview';
            return (
              <a key={item.label} href={item.href} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '9px 12px', borderRadius: 6, marginBottom: 2,
                textDecoration: 'none',
                background: active ? 'rgba(99,102,241,0.12)' : 'transparent',
                borderLeft: `2px solid ${active ? 'var(--accent-indigo)' : 'transparent'}`,
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: 13, fontWeight: active ? 600 : 400,
                transition: 'background 0.15s, color 0.15s',
              }}>
                <span style={{
                  fontSize: 13, width: 18, textAlign: 'center', flexShrink: 0,
                  color: active ? 'var(--accent-indigo-light)' : 'var(--text-dim)',
                }}>{item.icon}</span>
                {item.label}
              </a>
            );
          })}

          <div style={{
            margin: '18px 0 8px', padding: '0 12px',
            fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
            color: 'var(--text-dim)', letterSpacing: 2, fontWeight: 600,
          }}>
            INTEGRATIONS
          </div>

          {INTEGRATION_ITEMS.map(item => (
            <a key={item.label} href={item.href} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 12px', borderRadius: 6, marginBottom: 2,
              textDecoration: 'none',
              color: 'var(--text-dim)', fontSize: 13,
              transition: 'color 0.15s, background 0.15s',
            }}>
              <span style={{ fontSize: 13, width: 18, textAlign: 'center', flexShrink: 0 }}>{item.icon}</span>
              {item.label}
            </a>
          ))}
        </nav>

        {/* User info */}
        {user && (
          <div style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border-default)',
            display: 'flex', alignItems: 'center', gap: 10,
            flexShrink: 0,
          }}>
            <div style={{
              width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
              background: 'rgba(99,102,241,0.15)',
              border: '1px solid rgba(99,102,241,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700,
              color: 'var(--accent-indigo-light)',
              fontFamily: 'var(--font-jetbrains-mono), monospace',
            }}>
              {user.initials}
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{
                fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {user.name}
              </div>
              <div style={{
                fontSize: 10, color: 'var(--text-dim)',
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                {user.email}
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <main style={{ flex: 1, overflowY: 'auto', padding: '28px 32px' }}>

        {/* Service Health ─────────────────────────────────────────────── */}
        <section style={{ marginBottom: 28 }}>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginBottom: 14,
          }}>
            <span style={{
              fontSize: 10,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              fontWeight: 600, letterSpacing: 2, color: 'var(--text-muted)',
            }}>
              SERVICE HEALTH
            </span>
            <a href="/dashboard" style={{
              fontSize: 11, color: 'var(--accent-indigo-light)',
              textDecoration: 'none',
              fontFamily: 'var(--font-jetbrains-mono), monospace',
            }}>
              View Status Page
            </a>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
            {SERVICES.map(svc => {
              const h = svcHealth(svc.slug);
              const c = HC[h];
              return (
                <div key={svc.slug} className="wr-panel" style={{
                  padding: '16px 18px',
                  display: 'flex', alignItems: 'center', gap: 14,
                }}>
                  <div style={{
                    width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
                    background: `${c}18`, border: `1px solid ${c}40`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 18, color: c,
                  }}>
                    {svc.icon}
                  </div>
                  <div>
                    <div style={{
                      fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4,
                    }}>
                      {svc.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <span
                        style={{
                          width: 6, height: 6, borderRadius: '50%',
                          background: c, display: 'inline-block',
                        }}
                        className={h !== 'healthy' ? 'wr-dot-pulse' : ''}
                      />
                      <span style={{
                        fontSize: 10,
                        fontFamily: 'var(--font-jetbrains-mono), monospace',
                        color: c,
                      }}>
                        {HL[h]}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Stats row ──────────────────────────────────────────────────── */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 28 }}>
          {[
            {
              label: 'ACTIVE INCIDENTS',
              value: String(active.length),
              color: active.length > 0 ? 'var(--accent-red)' : 'var(--accent-green)',
            },
            {
              label: 'AVG RESOLUTION',
              value: mttr > 0 ? `${mttr}m` : '—',
              color: 'var(--accent-green)',
            },
            {
              label: 'HIGH PRIORITY',
              value: String(highPri),
              color: highPri > 0 ? 'var(--accent-amber)' : 'var(--text-dim)',
            },
            {
              label: 'GLOBAL UPTIME',
              value: '99.98%',
              color: 'var(--accent-indigo-light)',
            },
          ].map(s => (
            <div key={s.label} className="wr-panel" style={{ padding: '20px 22px' }}>
              <div style={{
                fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--text-dim)', letterSpacing: 2, marginBottom: 12,
              }}>
                {s.label}
              </div>
              <div style={{
                fontSize: 34, fontWeight: 700,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: s.color, lineHeight: 1,
              }}>
                {s.value}
              </div>
            </div>
          ))}
        </section>

        {/* Active Response table ──────────────────────────────────────── */}
        <section className="wr-panel">
          {/* Header */}
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-default)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
              Active Response
            </span>
            <a href="/dashboard" style={{
              fontSize: 11,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-indigo-light)', textDecoration: 'none',
              padding: '5px 13px', borderRadius: 4,
              background: 'rgba(99,102,241,0.08)',
              border: '1px solid rgba(99,102,241,0.2)',
              transition: 'background 0.15s',
            }}>
              Open War Room →
            </a>
          </div>

          {/* Column headers */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 110px 80px 160px 130px',
            padding: '8px 20px',
            borderBottom: '1px solid var(--border-default)',
            fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
            color: 'var(--text-dim)', letterSpacing: 1.5,
          }}>
            <span>INCIDENT</span>
            <span>STATUS</span>
            <span>PRIORITY</span>
            <span>REPORTER</span>
            <span>CREATED</span>
          </div>

          {/* Rows */}
          {loading ? (
            <div style={{
              padding: '44px 20px', textAlign: 'center',
              fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--text-dim)',
            }}>
              ◈ Loading...
            </div>
          ) : tableRows.length === 0 ? (
            <div style={{ padding: '56px 20px', textAlign: 'center' }}>
              <div style={{ fontSize: 26, color: 'var(--accent-green)', marginBottom: 10 }}>✓</div>
              <div style={{
                fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--accent-green)', marginBottom: 4,
              }}>
                All Systems Operational
              </div>
              <div style={{
                fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--text-dim)',
              }}>
                No active incidents
              </div>
            </div>
          ) : (
            tableRows.map((inc, i) => {
              const reporter = team.find(m => (inc.assigned_to || [])[0] === m.id);
              const sc = inc.severity === 'P0' ? 'var(--accent-red)'
                       : inc.severity === 'P1' ? 'var(--accent-amber)' : '#60a5fa';
              const tc = inc.status === 'triggered' ? 'var(--accent-red)' : 'var(--accent-amber)';

              return (
                <a
                  key={inc.id}
                  href="/dashboard"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 110px 80px 160px 130px',
                    padding: '13px 20px',
                    textDecoration: 'none',
                    borderBottom: i < tableRows.length - 1
                      ? '1px solid var(--border-default)' : 'none',
                    transition: 'background 0.12s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.04)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  {/* Title */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    paddingRight: 12, minWidth: 0,
                  }}>
                    <span
                      style={{ width: 5, height: 5, borderRadius: '50%', background: tc, flexShrink: 0 }}
                      className="wr-dot-pulse"
                    />
                    <span style={{
                      fontSize: 13, color: 'var(--text-primary)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {inc.title}
                    </span>
                  </div>

                  {/* Status badge */}
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span style={{
                      fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
                      color: tc, background: `${tc}18`,
                      padding: '2px 8px', borderRadius: 3,
                    }}>
                      {inc.status.toUpperCase()}
                    </span>
                  </div>

                  {/* Severity */}
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span style={{
                      fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace',
                      fontWeight: 700, color: sc,
                    }}>
                      {inc.severity}
                    </span>
                  </div>

                  {/* Reporter */}
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    {reporter ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <span style={{
                          width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                          background: 'rgba(99,102,241,0.15)',
                          border: '1px solid rgba(99,102,241,0.3)',
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 8, fontWeight: 700,
                          color: 'var(--accent-indigo-light)',
                          fontFamily: 'var(--font-jetbrains-mono), monospace',
                        }}>
                          {reporter.avatar}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {reporter.name.split(' ')[0]}
                        </span>
                      </span>
                    ) : (
                      <span style={{
                        fontSize: 11, color: 'var(--text-dim)',
                        fontFamily: 'var(--font-jetbrains-mono), monospace',
                      }}>
                        Unassigned
                      </span>
                    )}
                  </div>

                  {/* Created */}
                  <div style={{
                    display: 'flex', alignItems: 'center',
                    fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace',
                    color: 'var(--text-dim)',
                  }}>
                    {new Date(inc.created_at).toLocaleString(undefined, {
                      month: 'short', day: 'numeric',
                      hour: '2-digit', minute: '2-digit',
                    })}
                  </div>
                </a>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}
