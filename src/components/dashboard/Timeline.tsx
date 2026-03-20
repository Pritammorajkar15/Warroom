'use client';

import { useState, useMemo } from 'react';
import { Incident } from './IncidentList';
import { TeamMember } from './TeamPanel';

export interface TimelineEntry {
  id: string;
  event: string;
  detail: string | null;
  type: string;
  actor: string | null;
  created_at: string;
}

const TYPE_COLORS: Record<string, string> = {
  detected: 'var(--accent-red)',
  analysis: 'var(--accent-indigo)',
  assigned: 'var(--accent-indigo-light)',
  jira: '#60a5fa',
  deploy: 'var(--accent-amber)',
  resolved: 'var(--accent-green)',
};

const SEV_COLORS: Record<string, string> = {
  P0: 'var(--accent-red)',
  P1: 'var(--accent-amber)',
  P2: '#60a5fa',
  P3: 'var(--accent-indigo-light)',
};

interface Props {
  incidents: Incident[];
  team: TeamMember[];
  liveEntries: TimelineEntry[];
  liveIncidentId?: string | null;
}

function deriveEntries(inc: Incident, team: TeamMember[]): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const base = new Date(inc.created_at).getTime();

  entries.push({
    id: `${inc.id}-detected`,
    event: 'Incident Detected',
    detail: `${inc.severity} — ${(inc.affected_services || []).join(', ') || 'unknown services'}`,
    type: 'detected',
    actor: 'System',
    created_at: inc.created_at,
  });

  if (inc.ai_analysis) {
    entries.push({
      id: `${inc.id}-analysis`,
      event: 'AI Analysis Complete',
      detail: 'Root cause identified — see analysis panel',
      type: 'analysis',
      actor: 'Claude AI',
      created_at: new Date(base + 2 * 60 * 1000).toISOString(),
    });
  }

  if (inc.assigned_to?.length) {
    const names = inc.assigned_to
      .map(id => team.find(m => m.id === id)?.name)
      .filter(Boolean)
      .join(', ');
    entries.push({
      id: `${inc.id}-assigned`,
      event: 'Team Assigned',
      detail: names || `${inc.assigned_to.length} member(s)`,
      type: 'assigned',
      actor: 'War Room AI',
      created_at: new Date(base + 2.5 * 60 * 1000).toISOString(),
    });
  }

  if (inc.jira_key) {
    entries.push({
      id: `${inc.id}-jira`,
      event: 'Jira Ticket Created',
      detail: inc.jira_key,
      type: 'jira',
      actor: 'War Room AI',
      created_at: new Date(base + 3 * 60 * 1000).toISOString(),
    });
  }

  if (inc.resolved_at) {
    const detail = inc.duration_seconds
      ? `Resolved in ${Math.floor(inc.duration_seconds / 60)}m ${inc.duration_seconds % 60}s`
      : 'Incident closed';
    entries.push({
      id: `${inc.id}-resolved`,
      event: 'Incident Resolved',
      detail,
      type: 'resolved',
      actor: 'System',
      created_at: inc.resolved_at,
    });
  }

  return entries;
}

function EntryList({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return (
      <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
        No timeline events yet
      </div>
    );
  }
  return (
    <div style={{ position: 'relative', paddingLeft: 24 }}>
      <div style={{ position: 'absolute', left: 6, top: 6, bottom: 6, width: 1, background: 'var(--border-default)' }} />
      {entries.map((entry, i) => {
        const color = TYPE_COLORS[entry.type] || 'var(--text-muted)';
        return (
          <div key={entry.id} className="wr-fade-in" style={{ position: 'relative', marginBottom: i < entries.length - 1 ? 20 : 0 }}>
            <div style={{ position: 'absolute', left: -24, top: 2, width: 12, height: 12, borderRadius: '50%', background: color, border: '2px solid var(--bg-primary)', filter: `drop-shadow(0 0 4px ${color})` }} />
            <div style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', marginBottom: 3 }}>
              {new Date(entry.created_at).toLocaleTimeString()}
              {entry.actor && <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>{entry.actor}</span>}
            </div>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', marginBottom: 2 }}>{entry.event}</div>
            {entry.detail && <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>{entry.detail}</div>}
          </div>
        );
      })}
    </div>
  );
}

export default function Timeline({ incidents, team, liveEntries, liveIncidentId }: Props) {
  const sortedIncidents = useMemo(
    () => [...incidents].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [incidents]
  );

  const [selectedId, setSelectedId] = useState<string | null>(() => liveIncidentId || sortedIncidents[0]?.id || null);

  const selectedIncident = incidents.find(i => i.id === selectedId) ?? null;
  const isLive = selectedId === liveIncidentId && !!liveIncidentId;
  const entries = useMemo(() => {
    if (isLive) return liveEntries;
    if (!selectedIncident) return [];
    return deriveEntries(selectedIncident, team);
  }, [selectedIncident, isLive, liveEntries, team]);

  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>

      {/* ── Incident Picker ─────────────────────── */}
      <div className="wr-panel" style={{ width: 260, padding: 0, flexShrink: 0, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-default)', fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 600, letterSpacing: 1.5, color: 'var(--text-secondary)' }}>
          INCIDENTS
          <span style={{ marginLeft: 8, fontWeight: 400, color: 'var(--text-dim)' }}>({sortedIncidents.length})</span>
        </div>
        <div style={{ maxHeight: 600, overflowY: 'auto' }}>
          {sortedIncidents.length === 0 ? (
            <div style={{ padding: '24px 14px', fontSize: 11, color: 'var(--text-dim)', fontFamily: 'var(--font-jetbrains-mono), monospace', textAlign: 'center' }}>
              No incidents yet
            </div>
          ) : sortedIncidents.map(inc => {
            const isSelected = selectedId === inc.id;
            const isThisLive = inc.id === liveIncidentId;
            const sevColor = SEV_COLORS[inc.severity] || 'var(--text-muted)';
            const stColor = inc.status === 'resolved' ? 'var(--accent-green)' : inc.status === 'investigating' ? 'var(--accent-amber)' : 'var(--accent-red)';
            return (
              <div
                key={inc.id}
                onClick={() => setSelectedId(inc.id)}
                style={{
                  padding: '10px 14px',
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--border-default)',
                  background: isSelected ? 'rgba(99,102,241,0.07)' : 'transparent',
                  borderLeft: `2px solid ${isSelected ? 'var(--accent-indigo)' : 'transparent'}`,
                  transition: 'background 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: sevColor, fontWeight: 700, flexShrink: 0 }}>{inc.severity}</span>
                  {isThisLive && (
                    <span className="wr-badge-blink" style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', padding: '1px 5px', borderRadius: 2, border: '1px solid rgba(248,113,113,0.2)', flexShrink: 0 }}>LIVE</span>
                  )}
                  <span style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: stColor, flexShrink: 0 }}>{inc.status.toUpperCase()}</span>
                </div>
                <div style={{ fontSize: 11, color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)', lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                  {inc.title}
                </div>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', marginTop: 4 }}>
                  {new Date(inc.created_at).toLocaleString()}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Timeline entries ─────────────────────── */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="wr-panel" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 600, letterSpacing: 1.5, color: 'var(--text-secondary)' }}>
              INCIDENT TIMELINE
            </div>
            {selectedIncident && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: SEV_COLORS[selectedIncident.severity] || 'var(--text-muted)', background: 'rgba(248,113,113,0.08)', padding: '2px 8px', borderRadius: 2 }}>
                  {selectedIncident.severity}
                </span>
                {isLive && (
                  <span className="wr-badge-blink" style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-red)', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', padding: '2px 8px', borderRadius: 2 }}>
                    ▲ LIVE
                  </span>
                )}
              </div>
            )}
          </div>

          {selectedIncident && (
            <div style={{ marginBottom: 16, paddingBottom: 16, borderBottom: '1px solid var(--border-default)' }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{selectedIncident.title}</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(selectedIncident.affected_services || []).map(s => (
                  <span key={s} style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', background: 'rgba(99,102,241,0.08)', padding: '2px 6px', borderRadius: 2 }}>{s}</span>
                ))}
              </div>
            </div>
          )}

          <EntryList entries={entries} />
        </div>
      </div>

      {/* ── Right sidebar: summary + AI analysis ─── */}
      {selectedIncident && (
        <div style={{ width: 300, display: 'flex', flexDirection: 'column', gap: 12, flexShrink: 0 }}>

          {/* Incident summary */}
          <div className="wr-panel" style={{ padding: 16 }}>
            <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 10 }}>
              INCIDENT SUMMARY
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              {[
                { label: 'SEVERITY', value: selectedIncident.severity, color: SEV_COLORS[selectedIncident.severity] || 'var(--text-muted)' },
                { label: 'STATUS', value: selectedIncident.status.toUpperCase(), color: selectedIncident.status === 'resolved' ? 'var(--accent-green)' : selectedIncident.status === 'investigating' ? 'var(--accent-amber)' : 'var(--accent-red)' },
                { label: 'ASSIGNED', value: `${selectedIncident.assigned_to?.length ?? 0}`, color: 'var(--accent-indigo-light)' },
                { label: 'JIRA', value: selectedIncident.jira_key || '—', color: selectedIncident.jira_key ? '#60a5fa' : 'var(--text-dim)' },
              ].map(stat => (
                <div key={stat.label} style={{ background: 'rgba(4,5,15,0.5)', border: '1px solid var(--border-default)', borderRadius: 3, padding: '8px 10px' }}>
                  <div style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 4 }}>{stat.label}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--font-jetbrains-mono), monospace', color: stat.color }}>{stat.value}</div>
                </div>
              ))}
            </div>
            {selectedIncident.duration_seconds != null && (
              <div style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)' }}>
                Duration: {Math.floor(selectedIncident.duration_seconds / 60)}m {selectedIncident.duration_seconds % 60}s
              </div>
            )}
          </div>

          {/* AI Analysis */}
          {selectedIncident.ai_analysis && (
            <div className="wr-panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 10 }}>
                AI ANALYSIS
              </div>
              <pre style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, maxHeight: 360, overflowY: 'auto' }}>
                {selectedIncident.ai_analysis}
              </pre>
            </div>
          )}

          {/* Stakeholder message */}
          {selectedIncident.stakeholder_message && (
            <div className="wr-panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 10 }}>
                STAKEHOLDER COMMS
              </div>
              <pre style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, maxHeight: 200, overflowY: 'auto' }}>
                {selectedIncident.stakeholder_message}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
