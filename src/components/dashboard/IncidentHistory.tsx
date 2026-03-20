'use client';

import { useState, useMemo, useCallback, useRef } from 'react';
import { Incident } from './IncidentList';

const SEVERITY_COLORS: Record<string, { bg: string; color: string; border: string }> = {
  P0: { bg: 'rgba(248,113,113,0.1)', color: '#f87171', border: 'rgba(248,113,113,0.3)' },
  P1: { bg: 'rgba(251,191,36,0.1)', color: '#fbbf24', border: 'rgba(251,191,36,0.3)' },
  P2: { bg: 'rgba(96,165,250,0.1)', color: '#60a5fa', border: 'rgba(96,165,250,0.3)' },
  P3: { bg: 'rgba(99,102,241,0.1)', color: '#818cf8', border: 'rgba(99,102,241,0.3)' },
};

type FilterKey = 'all' | 'P0' | 'P1' | 'resolved' | 'week';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${s}s`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  });
}

interface Props {
  incidents: Incident[];
  onUpdateIncident: (id: string, fields: Partial<Incident>) => void;
  onDeleteIncidents?: (ids: string[]) => void;
}

export default function IncidentHistory({ incidents, onUpdateIncident, onDeleteIncidents }: Props) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedId, setSelectedId] = useState<string | null>(incidents[0]?.id || null);
  const [replaying, setReplaying] = useState(false);
  const [replayAnalysis, setReplayAnalysis] = useState('');
  const replayPanelRef = useRef<HTMLDivElement>(null);

  // Bulk select state
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const sorted = useMemo(() => {
    return [...incidents].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [incidents]);

  const filtered = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    if (filter === 'P0') return sorted.filter(i => i.severity === 'P0');
    if (filter === 'P1') return sorted.filter(i => i.severity === 'P1');
    if (filter === 'resolved') return sorted.filter(i => i.status === 'resolved');
    if (filter === 'week') return sorted.filter(i => new Date(i.created_at).getTime() > weekAgo);
    return sorted;
  }, [sorted, filter]);

  const selected = incidents.find(i => i.id === selectedId);

  const getDuration = (inc: Incident): string => {
    if (inc.duration_seconds) return formatDuration(inc.duration_seconds);
    if (inc.resolved_at) {
      const secs = Math.round((new Date(inc.resolved_at).getTime() - new Date(inc.created_at).getTime()) / 1000);
      return formatDuration(Math.max(0, secs));
    }
    return 'ACTIVE';
  };

  // Checkbox helpers
  const allFilteredChecked = filtered.length > 0 && filtered.every(i => checkedIds.has(i.id));
  const someChecked = checkedIds.size > 0;

  const toggleCheck = (id: string) => {
    setCheckedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allFilteredChecked) {
      setCheckedIds(prev => {
        const next = new Set(prev);
        filtered.forEach(i => next.delete(i.id));
        return next;
      });
    } else {
      setCheckedIds(prev => {
        const next = new Set(prev);
        filtered.forEach(i => next.add(i.id));
        return next;
      });
    }
  };

  const handleClearSelected = () => {
    setShowClearConfirm(true);
  };

  const confirmClear = () => {
    if (onDeleteIncidents) {
      onDeleteIncidents([...checkedIds]);
    }
    setCheckedIds(new Set());
    setShowClearConfirm(false);
    // If selected incident was deleted, clear selection
    if (selectedId && checkedIds.has(selectedId)) setSelectedId(null);
  };

  const checkedHasP0 = [...checkedIds].some(id => incidents.find(i => i.id === id)?.severity === 'P0');

  const handleReplay = useCallback(async () => {
    if (!selected) return;
    setReplaying(true);
    setReplayAnalysis('');
    setTimeout(() => replayPanelRef.current?.scrollIntoView({ behavior: 'smooth' }), 150);

    let logContext = selected.event_logs?.join('\n') || '';
    if (!logContext) {
      try {
        const service = selected.affected_services?.[0];
        const windowMins = 30;
        const url = service
          ? `/api/events?service=${encodeURIComponent(service)}&window=${windowMins}`
          : `/api/events?window=${windowMins}`;
        const res = await fetch(url);
        if (res.ok) {
          const events: Array<{ level: string; service_slug: string; message: string }> = await res.json();
          logContext = events.map(e => `[${e.level}] ${e.service_slug}: ${e.message}`).join('\n');
        }
      } catch { /* continue with empty */ }
    }
    if (!logContext) {
      logContext = `[${selected.severity}] ${selected.affected_services?.join(', ') || 'unknown'}: ${selected.title}`;
    }

    try {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incident: { title: selected.title, severity: selected.severity, affected_services: selected.affected_services },
          logs: logContext,
          team: [],
        }),
      });

      if (!response.ok) throw new Error('failed');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let full = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          for (const line of decoder.decode(value).split('\n')) {
            if (line.startsWith('data: ')) {
              const d = line.slice(6);
              if (d === '[DONE]') break;
              try {
                const p = JSON.parse(d);
                if (p.text) { full += p.text; setReplayAnalysis(full); }
              } catch { /* skip */ }
            }
          }
        }
      }

      onUpdateIncident(selected.id, { replay_analysis: full });
    } catch {
      setReplayAnalysis('⚠  Replay analysis failed — AI endpoint unreachable.\n\nShowing cached analysis instead.');
    } finally {
      setReplaying(false);
    }
  }, [selected, onUpdateIncident]);

  const displayAnalysis = replayAnalysis || (replaying ? '' : selected?.replay_analysis || selected?.ai_analysis || '');

  const FILTERS: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'P0', label: 'P0' },
    { key: 'P1', label: 'P1' },
    { key: 'resolved', label: 'Resolved' },
    { key: 'week', label: 'This Week' },
  ];

  const modalOverlay: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(4,5,15,0.85)', backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
  };

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 120px)' }}>
      {/* ── Bulk Clear Confirmation Modal ── */}
      {showClearConfirm && (
        <div style={modalOverlay} onClick={() => setShowClearConfirm(false)}>
          <div className="wr-panel" style={{ width: 440, padding: 28, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 28, marginBottom: 12 }}>🗑</div>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Clear {checkedIds.size} incident{checkedIds.size > 1 ? 's' : ''}?</div>
            {checkedHasP0 && (
              <div style={{ fontSize: 11, color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 3, padding: '8px 14px', marginBottom: 12, fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
                ⚠ Selection includes P0 incidents. This is permanent and irreversible.
              </div>
            )}
            <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 24 }}>
              This will permanently delete {checkedIds.size} incident record{checkedIds.size > 1 ? 's' : ''} from history. This action cannot be undone.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button className="wr-btn" onClick={() => setShowClearConfirm(false)}
                style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '9px 20px', fontSize: 12 }}>
                Cancel
              </button>
              <button className="wr-btn wr-btn--danger" onClick={confirmClear} style={{ padding: '9px 20px', fontSize: 12 }}>
                Clear {checkedIds.size} Record{checkedIds.size > 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Left: incident list ── */}
      <div className="wr-panel" style={{ width: 380, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-default)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5 }}>
              INCIDENT HISTORY
            </div>
            {someChecked && onDeleteIncidents && (
              <button
                className="wr-btn wr-btn--danger"
                onClick={handleClearSelected}
                style={{ fontSize: 10, padding: '4px 10px' }}
              >
                Clear {checkedIds.size} selected
              </button>
            )}
          </div>
          {/* Filters */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
            {FILTERS.map(({ key, label }) => {
              const active = filter === key;
              const col = key === 'P0' ? 'var(--accent-red)'
                : key === 'P1' ? 'var(--accent-amber)'
                : key === 'resolved' ? 'var(--accent-green)'
                : 'var(--accent-indigo-light)';
              return (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  style={{
                    fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', padding: '3px 8px', borderRadius: 2, cursor: 'pointer',
                    background: active ? (key === 'all' ? 'rgba(99,102,241,0.1)' : `${col}15`) : 'transparent',
                    border: `1px solid ${active ? col : 'var(--border-default)'}`,
                    color: active ? (key === 'all' ? 'var(--accent-indigo-light)' : col) : 'var(--text-muted)',
                    transition: 'all 0.15s',
                  }}
                >
                  {label}
                </button>
              );
            })}
            <span style={{ marginLeft: 'auto', fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>
              {filtered.length}/{incidents.length}
            </span>
          </div>
        </div>

        {/* Select All row */}
        {onDeleteIncidents && filtered.length > 0 && (
          <div style={{ padding: '6px 14px', borderBottom: '1px solid var(--border-default)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={allFilteredChecked}
              onChange={toggleAll}
              style={{ cursor: 'pointer', accentColor: 'var(--accent-indigo)' }}
            />
            <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>
              {allFilteredChecked ? 'Deselect all' : `Select all ${filtered.length}`}
            </span>
          </div>
        )}

        {/* List */}
        <div style={{ overflowY: 'auto', flex: 1 }}>
          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
              No incidents match filter
            </div>
          )}
          {filtered.map(inc => {
            const sev = SEVERITY_COLORS[inc.severity] || SEVERITY_COLORS.P2;
            const isSelected = selectedId === inc.id;
            const isChecked = checkedIds.has(inc.id);
            const dur = getDuration(inc);
            return (
              <div
                key={inc.id}
                onClick={() => { setSelectedId(inc.id); setReplayAnalysis(''); }}
                style={{
                  padding: '10px 14px', borderBottom: '1px solid var(--border-default)',
                  borderLeft: isSelected ? '2px solid var(--accent-indigo)' : '2px solid transparent',
                  background: isChecked ? 'rgba(99,102,241,0.04)' : isSelected ? 'rgba(99,102,241,0.05)' : 'transparent',
                  cursor: 'pointer', transition: 'all 0.15s',
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                }}
              >
                {/* Checkbox */}
                {onDeleteIncidents && (
                  <div onClick={e => { e.stopPropagation(); toggleCheck(inc.id); }} style={{ paddingTop: 2, flexShrink: 0 }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleCheck(inc.id)}
                      style={{ cursor: 'pointer', accentColor: 'var(--accent-indigo)' }}
                    />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', background: sev.bg, color: sev.color, border: `1px solid ${sev.border}`, padding: '1px 5px', borderRadius: 2, flexShrink: 0 }}>
                      {inc.severity}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {inc.title}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', flex: 1, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                      {inc.affected_services?.slice(0, 3).join(' · ')}
                      {(inc.affected_services?.length || 0) > 3 ? ` +${(inc.affected_services?.length || 0) - 3}` : ''}
                    </span>
                    {inc.status === 'resolved' ? (
                      <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-green)', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.2)', padding: '1px 5px', borderRadius: 2, flexShrink: 0 }}>RESOLVED</span>
                    ) : (
                      <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.2)', padding: '1px 5px', borderRadius: 2, flexShrink: 0 }}>OPEN</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>{formatDate(inc.created_at)}</span>
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: dur === 'ACTIVE' ? 'var(--accent-amber)' : 'var(--text-dim)' }}>
                      {dur === 'ACTIVE' ? '● LIVE' : `⏱ ${dur}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Right: detail panel ── */}
      {selected ? (
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Metadata card */}
          <div className="wr-panel" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  {(() => {
                    const sev = SEVERITY_COLORS[selected.severity] || SEVERITY_COLORS.P2;
                    return (
                      <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', background: sev.bg, color: sev.color, border: `1px solid ${sev.border}`, padding: '2px 7px', borderRadius: 2 }}>
                        {selected.severity}
                      </span>
                    );
                  })()}
                  <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: selected.status === 'resolved' ? 'var(--accent-green)' : 'var(--accent-amber)', background: selected.status === 'resolved' ? 'rgba(52,211,153,0.1)' : 'rgba(251,191,36,0.1)', padding: '2px 7px', borderRadius: 2 }}>
                    {selected.status.toUpperCase()}
                  </span>
                  {selected.jira_key && (
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', background: 'rgba(99,102,241,0.1)', padding: '2px 7px', borderRadius: 2 }}>
                      {selected.jira_key}
                    </span>
                  )}
                  {selected.replay_analysis && !replayAnalysis && (
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo-light)', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', padding: '1px 6px', borderRadius: 2 }}>
                      HAS REPLAY
                    </span>
                  )}
                </div>
                <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>{selected.title}</h3>
              </div>

              <button className="wr-btn wr-btn--primary" onClick={handleReplay} disabled={replaying}
                style={{ fontSize: 11, padding: '8px 14px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                {replaying ? (
                  <><span className="wr-dot-pulse" style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', display: 'inline-block' }} />REPLAYING...</>
                ) : '⟳ REPLAY ANALYSIS'}
              </button>
            </div>

            {/* Stat grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
              {[
                { label: 'CREATED', value: formatDate(selected.created_at) },
                { label: 'RESOLVED', value: selected.resolved_at ? formatDate(selected.resolved_at) : '—' },
                { label: 'DURATION', value: getDuration(selected) },
                { label: 'ASSIGNED', value: `${selected.assigned_to?.length || 0} engineers` },
              ].map(s => (
                <div key={s.label} style={{ padding: '8px 10px', background: 'rgba(4,5,15,0.5)', borderRadius: 3, border: '1px solid var(--border-default)' }}>
                  <div style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 4 }}>{s.label}</div>
                  <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)' }}>{s.value}</div>
                </div>
              ))}
            </div>

            {/* Affected services */}
            <div>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>AFFECTED SERVICES</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {selected.affected_services?.map(s => (
                  <span key={s} style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', background: 'rgba(99,102,241,0.08)', padding: '2px 7px', borderRadius: 2 }}>
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* AI Analysis panel */}
          {(displayAnalysis || replaying) && (
            <div className="wr-panel" style={{ padding: 16 }} ref={replayPanelRef}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5 }}>
                  {replayAnalysis || replaying ? 'REPLAY ANALYSIS' : 'AI ROOT CAUSE ANALYSIS'}
                </div>
                {replaying && (
                  <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-amber)', background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.2)', padding: '1px 6px', borderRadius: 2 }}>REPLAYING</span>
                )}
                {!replaying && replayAnalysis && (
                  <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-green)', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.2)', padding: '1px 6px', borderRadius: 2 }}>FRESH ANALYSIS</span>
                )}
              </div>
              <pre style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.65, background: 'rgba(4,5,15,0.5)', padding: 12, borderRadius: 3, border: '1px solid var(--border-default)', margin: 0, maxHeight: 320, overflowY: 'auto' }}>
                {displayAnalysis}
                {replaying && <span className="wr-blink-cursor">▋</span>}
              </pre>
            </div>
          )}

          {/* Stakeholder message */}
          {selected.stakeholder_message && (
            <div className="wr-panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 10 }}>STAKEHOLDER MESSAGE</div>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.65, margin: 0, whiteSpace: 'pre-wrap' }}>
                {selected.stakeholder_message}
              </p>
            </div>
          )}

          {/* Event logs */}
          {selected.event_logs?.length ? (
            <div className="wr-panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                EVENT LOGS
                <span style={{ color: 'var(--text-dim)' }}>({selected.event_logs.length} entries)</span>
              </div>
              <div style={{ background: 'rgba(4,5,15,0.5)', borderRadius: 3, border: '1px solid var(--border-default)', padding: '6px 0', maxHeight: 200, overflowY: 'auto' }}>
                {selected.event_logs.map((log, i) => {
                  const isCritical = log.includes('[CRITICAL]');
                  const isError = log.includes('[ERROR]');
                  const isWarn = log.includes('[WARN]');
                  const isSuccess = log.includes('[SUCCESS]') || log.includes('[INFO]');
                  const color = isCritical ? 'var(--accent-red)' : isError ? 'var(--accent-amber)' : isWarn ? '#fbbf24' : isSuccess ? 'var(--accent-green)' : 'var(--text-secondary)';
                  return (
                    <div key={i} style={{ padding: '3px 12px', fontFamily: 'var(--font-jetbrains-mono), monospace', fontSize: 10, color, lineHeight: 1.5 }}>
                      {log}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {!displayAnalysis && !replaying && (
            <div className="wr-panel" style={{ padding: 32, textAlign: 'center', color: 'var(--text-dim)', fontFamily: 'var(--font-jetbrains-mono), monospace', fontSize: 12 }}>
              No analysis yet — click ⟳ REPLAY ANALYSIS to run AI analysis on this incident.
            </div>
          )}
        </div>
      ) : (
        <div className="wr-panel" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontFamily: 'var(--font-jetbrains-mono), monospace', fontSize: 12 }}>
            <div style={{ fontSize: 28, marginBottom: 12, opacity: 0.3 }}>◷</div>
            Select an incident to view details
          </div>
        </div>
      )}
    </div>
  );
}
