'use client';

import { useState, useMemo } from 'react';

export interface Incident {
  id: string;
  title: string;
  severity: string;
  status: string;
  root_cause: string | null;
  ai_analysis: string | null;
  affected_services: string[];
  jira_key: string | null;
  assigned_to: string[];
  resolved_at: string | null;
  created_at: string;
  // Extended fields for history & replay
  event_logs?: string[];
  stakeholder_message?: string;
  replay_analysis?: string | null;
  duration_seconds?: number;
}

const SEVERITY_COLORS: Record<string, { bg: string; color: string; border: string }> = {
  P0: { bg: 'rgba(248,113,113,0.1)', color: '#f87171', border: 'rgba(248,113,113,0.3)' },
  P1: { bg: 'rgba(251,191,36,0.1)', color: '#fbbf24', border: 'rgba(251,191,36,0.3)' },
  P2: { bg: 'rgba(96,165,250,0.1)', color: '#60a5fa', border: 'rgba(96,165,250,0.3)' },
  P3: { bg: 'rgba(99,102,241,0.1)', color: '#818cf8', border: 'rgba(99,102,241,0.3)' },
};

const STATUS_COLORS: Record<string, string> = {
  triggered: 'var(--accent-red)',
  investigating: 'var(--accent-amber)',
  resolved: 'var(--accent-green)',
};

interface EditState {
  title: string;
  severity: string;
  status: string;
  affected_services: string; // comma-separated
  root_cause: string;
}

interface Props {
  incidents: Incident[];
  onSelect: (incident: Incident) => void;
  selectedId?: string | null;
  onCreateJira?: (incidentId: string) => void;
  jiraLoading?: boolean;
  onUpdate?: (id: string, fields: Partial<Incident>) => void;
  onDelete?: (id: string) => void;
  onAnalyze?: (incidentId: string) => void;
  analyzingId?: string | null;
}

export default function IncidentList({
  incidents, onSelect, selectedId, onCreateJira, jiraLoading, onUpdate, onDelete, onAnalyze, analyzingId,
}: Props) {
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'P0' | 'P1' | 'P2' | 'P3'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'triggered' | 'investigating' | 'resolved'>('all');
  const [sortKey, setSortKey] = useState<'newest' | 'oldest' | 'severity'>('newest');

  // Edit modal
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState<EditState>({ title: '', severity: 'P1', status: 'triggered', affected_services: '', root_cause: '' });
  const [editLoading, setEditLoading] = useState(false);

  // Delete confirmation
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    let list = [...incidents];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(i => i.title.toLowerCase().includes(q) || i.affected_services?.some(s => s.includes(q)));
    }
    if (severityFilter !== 'all') list = list.filter(i => i.severity === severityFilter);
    if (statusFilter !== 'all') list = list.filter(i => i.status === statusFilter);
    list.sort((a, b) => {
      if (sortKey === 'newest') return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (sortKey === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortKey === 'severity') return a.severity.localeCompare(b.severity);
      return 0;
    });
    return list;
  }, [incidents, search, severityFilter, statusFilter, sortKey]);

  const openEdit = (inc: Incident) => {
    setEditingId(inc.id);
    setEditState({
      title: inc.title,
      severity: inc.severity,
      status: inc.status,
      affected_services: (inc.affected_services || []).join(', '),
      root_cause: inc.root_cause || '',
    });
  };

  const saveEdit = async () => {
    if (!editingId || !onUpdate) return;
    setEditLoading(true);
    const fields: Partial<Incident> = {
      title: editState.title.trim(),
      severity: editState.severity,
      status: editState.status,
      affected_services: editState.affected_services.split(',').map(s => s.trim()).filter(Boolean),
      root_cause: editState.root_cause.trim() || null,
    };
    if (editState.status === 'resolved') {
      fields.resolved_at = new Date().toISOString();
    } else {
      fields.resolved_at = null;
    }
    await onUpdate(editingId, fields);
    setEditLoading(false);
    setEditingId(null);
  };

  const confirmDelete = async () => {
    if (!deletingId || !onDelete) return;
    onDelete(deletingId);
    setDeletingId(null);
  };

  const quickStatus = async (inc: Incident, newStatus: string) => {
    if (!onUpdate) return;
    const fields: Partial<Incident> = { status: newStatus };
    if (newStatus === 'resolved') {
      fields.resolved_at = new Date().toISOString();
    } else {
      fields.resolved_at = null;
    }
    onUpdate(inc.id, fields);
  };

  const modalOverlay: React.CSSProperties = {
    position: 'fixed', inset: 0, background: 'rgba(4,5,15,0.85)', backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
  };

  return (
    <div style={{ display: 'flex', gap: 16, height: '100%' }}>
      {/* ── Edit Modal ── */}
      {editingId && (
        <div style={modalOverlay} onClick={() => setEditingId(null)}>
          <div className="wr-panel" style={{ width: 520, padding: 24 }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 16 }}>
              EDIT INCIDENT
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>Title</label>
                <input className="wr-input" value={editState.title} onChange={e => setEditState(s => ({ ...s, title: e.target.value }))} style={{ width: '100%', boxSizing: 'border-box' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>Severity</label>
                  <select className="wr-input" value={editState.severity} onChange={e => setEditState(s => ({ ...s, severity: e.target.value }))} style={{ width: '100%', cursor: 'pointer' }}>
                    {['P0', 'P1', 'P2', 'P3'].map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>Status</label>
                  <select className="wr-input" value={editState.status} onChange={e => setEditState(s => ({ ...s, status: e.target.value }))} style={{ width: '100%', cursor: 'pointer' }}>
                    {['triggered', 'investigating', 'resolved'].map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>Affected Services <span style={{ color: 'var(--text-dim)' }}>(comma-separated)</span></label>
                <input className="wr-input" value={editState.affected_services} onChange={e => setEditState(s => ({ ...s, affected_services: e.target.value }))} placeholder="payments, db, gateway" style={{ width: '100%', boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>Root Cause</label>
                <textarea className="wr-input" value={editState.root_cause} onChange={e => setEditState(s => ({ ...s, root_cause: e.target.value }))} rows={3} style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical' }} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end' }}>
              <button className="wr-btn" onClick={() => setEditingId(null)} style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '8px 16px', fontSize: 12 }}>
                Cancel
              </button>
              <button className="wr-btn wr-btn--primary" onClick={saveEdit} disabled={editLoading || !editState.title.trim()} style={{ padding: '8px 20px', fontSize: 12 }}>
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ── */}
      {deletingId && (() => {
        const inc = incidents.find(i => i.id === deletingId);
        const isP0 = inc?.severity === 'P0';
        return (
          <div style={modalOverlay} onClick={() => setDeletingId(null)}>
            <div className="wr-panel" style={{ width: 420, padding: 24, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
              <div style={{ fontSize: 28, marginBottom: 12 }}>⚠</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Delete Incident?</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 8 }}>
                <span style={{ color: isP0 ? 'var(--accent-red)' : 'var(--accent-amber)', fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 600 }}>
                  {inc?.severity}
                </span>{' '}
                {inc?.title}
              </div>
              {isP0 && (
                <div style={{ fontSize: 11, color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 3, padding: '8px 12px', marginBottom: 8, fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
                  This is a P0 incident — deletion is permanent and irreversible.
                </div>
              )}
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 20 }}>This action cannot be undone.</div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button className="wr-btn" onClick={() => setDeletingId(null)} style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '8px 18px', fontSize: 12 }}>
                  Cancel
                </button>
                <button
                  className="wr-btn wr-btn--danger"
                  onClick={confirmDelete}
                  style={{ padding: '8px 18px', fontSize: 12 }}
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Table ── */}
      <div className="wr-panel" style={{ flex: 1, overflow: 'hidden' }}>
        {/* Toolbar */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-default)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
            <span style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', fontSize: 11, pointerEvents: 'none' }}>⌕</span>
            <input className="wr-input" placeholder="Search incidents..." value={search} onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 24, fontSize: 11, height: 30 }} />
          </div>
          {(['all', 'P0', 'P1', 'P2', 'P3'] as const).map(s => {
            const active = severityFilter === s;
            const col = s === 'P0' ? 'var(--accent-red)' : s === 'P1' ? 'var(--accent-amber)' : s === 'P2' ? '#60a5fa' : s === 'P3' ? 'var(--accent-indigo-light)' : 'var(--text-muted)';
            return (
              <button key={s} onClick={() => setSeverityFilter(s)} style={{
                fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', padding: '4px 8px', borderRadius: 2, cursor: 'pointer', height: 30,
                background: active && s !== 'all' ? `${col}15` : active ? 'rgba(99,102,241,0.08)' : 'transparent',
                border: `1px solid ${active ? col : 'var(--border-default)'}`,
                color: active ? col : 'var(--text-muted)',
              }}>{s === 'all' ? 'All Sev' : s}</button>
            );
          })}
          {(['all', 'triggered', 'investigating', 'resolved'] as const).map(s => {
            const active = statusFilter === s;
            const col = s === 'triggered' ? 'var(--accent-red)' : s === 'investigating' ? 'var(--accent-amber)' : s === 'resolved' ? 'var(--accent-green)' : 'var(--text-muted)';
            return (
              <button key={s} onClick={() => setStatusFilter(s)} style={{
                fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', padding: '4px 8px', borderRadius: 2, cursor: 'pointer', height: 30,
                background: active && s !== 'all' ? `${col}15` : active ? 'rgba(99,102,241,0.08)' : 'transparent',
                border: `1px solid ${active ? col : 'var(--border-default)'}`,
                color: active ? col : 'var(--text-muted)',
              }}>{s === 'all' ? 'All Status' : s.charAt(0).toUpperCase() + s.slice(1)}</button>
            );
          })}
          <select value={sortKey} onChange={e => setSortKey(e.target.value as typeof sortKey)} style={{
            background: 'rgba(4,5,15,0.6)', border: '1px solid var(--border-default)', borderRadius: 3,
            color: 'var(--text-muted)', padding: '4px 8px', fontFamily: 'var(--font-jetbrains-mono), monospace',
            fontSize: 10, outline: 'none', cursor: 'pointer', height: 30,
          }}>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="severity">By Severity</option>
          </select>
          <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', marginLeft: 'auto' }}>
            {filtered.length}/{incidents.length}
          </span>
        </div>

        {/* Column headers */}
        <div style={{
          display: 'grid', gridTemplateColumns: '70px 1fr 55px 95px 90px 90px 80px',
          fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)',
          letterSpacing: 1, padding: '8px 14px', borderBottom: '1px solid var(--border-default)',
        }}>
          <span>ID</span><span>TITLE</span><span>SEV</span><span>SERVICE</span><span>STATUS</span><span>ASSIGNED</span><span>ACTIONS</span>
        </div>

        <div style={{ overflowY: 'auto', maxHeight: 'calc(100vh - 260px)' }}>
          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
              {incidents.length === 0 ? 'No incidents recorded yet' : 'No incidents match your filters'}
            </div>
          )}
          {filtered.map((inc) => {
            const sev = SEVERITY_COLORS[inc.severity] || SEVERITY_COLORS.P2;
            const isSelected = selectedId === inc.id;
            return (
              <div
                key={inc.id}
                onClick={() => onSelect(inc)}
                style={{
                  display: 'grid', gridTemplateColumns: '70px 1fr 55px 95px 90px 90px 80px',
                  padding: '10px 14px', borderBottom: '1px solid var(--border-default)',
                  cursor: 'pointer', background: isSelected ? 'rgba(99,102,241,0.05)' : 'transparent',
                  transition: 'background 0.15s ease', alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)' }}>
                  {inc.id.slice(0, 6)}
                </span>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: 8 }}>
                  {inc.title}
                </span>
                <span>
                  <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', background: sev.bg, color: sev.color, border: `1px solid ${sev.border}`, padding: '2px 6px', borderRadius: 2 }}>
                    {inc.severity}
                  </span>
                </span>
                <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {inc.affected_services?.[0] || '—'}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: STATUS_COLORS[inc.status] || 'var(--text-dim)' }} className={inc.status === 'triggered' ? 'wr-dot-pulse' : ''} />
                  <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: STATUS_COLORS[inc.status] || 'var(--text-muted)' }}>
                    {inc.status.toUpperCase()}
                  </span>
                </span>
                <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)' }}>
                  {inc.assigned_to?.length || 0} assigned
                </span>
                {/* Action buttons */}
                <span style={{ display: 'flex', gap: 4 }} onClick={e => e.stopPropagation()}>
                  {onUpdate && (
                    <button
                      title="Edit"
                      onClick={() => openEdit(inc)}
                      style={{ background: 'transparent', border: '1px solid var(--border-default)', borderRadius: 2, color: 'var(--text-muted)', cursor: 'pointer', fontSize: 11, padding: '3px 7px', lineHeight: 1 }}
                    >
                      ✎
                    </button>
                  )}
                  {onDelete && (
                    <button
                      title="Delete"
                      onClick={() => setDeletingId(inc.id)}
                      style={{ background: 'transparent', border: '1px solid rgba(248,113,113,0.2)', borderRadius: 2, color: 'var(--accent-red)', cursor: 'pointer', fontSize: 11, padding: '3px 7px', lineHeight: 1 }}
                    >
                      ✕
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Detail sidebar ── */}
      {selectedId && (() => {
        const inc = incidents.find((i) => i.id === selectedId);
        if (!inc) return null;
        const sev = SEVERITY_COLORS[inc.severity] || SEVERITY_COLORS.P2;
        return (
          <div className="wr-panel" style={{ width: 320, padding: 16, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5 }}>
              INCIDENT DETAIL
            </div>
            <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>{inc.title}</h3>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', background: sev.bg, color: sev.color, border: `1px solid ${sev.border}`, padding: '3px 8px', borderRadius: 2 }}>{inc.severity}</span>
              <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: STATUS_COLORS[inc.status], background: 'rgba(99,102,241,0.05)', padding: '3px 8px', borderRadius: 2 }}>
                {inc.status.toUpperCase()}
              </span>
              {inc.jira_key && (
                <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', background: 'rgba(99,102,241,0.1)', padding: '3px 8px', borderRadius: 2 }}>
                  {inc.jira_key}
                </span>
              )}
            </div>

            {/* Quick status transitions */}
            {onUpdate && (
              <div>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>QUICK ACTIONS</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {inc.status === 'triggered' && (
                    <button className="wr-btn" onClick={() => quickStatus(inc, 'investigating')}
                      style={{ fontSize: 10, padding: '5px 10px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)', color: 'var(--accent-amber)' }}>
                      → Investigating
                    </button>
                  )}
                  {inc.status !== 'resolved' && (
                    <button className="wr-btn" onClick={() => quickStatus(inc, 'resolved')}
                      style={{ fontSize: 10, padding: '5px 10px', background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.3)', color: 'var(--accent-green)' }}>
                      ✓ Resolve
                    </button>
                  )}
                  {inc.status === 'resolved' && (
                    <button className="wr-btn" onClick={() => quickStatus(inc, 'triggered')}
                      style={{ fontSize: 10, padding: '5px 10px', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: 'var(--accent-red)' }}>
                      ↺ Re-open
                    </button>
                  )}
                </div>
              </div>
            )}

            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Affected Services</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {inc.affected_services?.map((s) => (
                  <span key={s} style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', background: 'rgba(99,102,241,0.08)', padding: '2px 6px', borderRadius: 2 }}>
                    {s}
                  </span>
                ))}
              </div>
            </div>

            {inc.root_cause && (
              <div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>Root Cause</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, padding: 10, background: 'rgba(4,5,15,0.5)', borderRadius: 3, border: '1px solid var(--border-default)' }}>
                  {inc.root_cause}
                </div>
              </div>
            )}

            <div style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>
              Created: {new Date(inc.created_at).toLocaleString()}
              {inc.resolved_at && <><br />Resolved: {new Date(inc.resolved_at).toLocaleString()}</>}
            </div>

            {/* Diagnose with AI */}
            {onAnalyze && !inc.ai_analysis && (
              <div style={{ marginBottom: 12, padding: '10px 12px', background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 3 }}>
                <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo-light)', marginBottom: 6 }}>◈ No AI analysis yet</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, lineHeight: 1.4 }}>Run Claude to identify the root cause, cascade chain, and recommended actions.</div>
                <button className="wr-btn wr-btn--primary" onClick={() => onAnalyze(inc.id)} disabled={analyzingId === inc.id}
                  style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '8px' }}>
                  {analyzingId === inc.id ? '◈ Analyzing…' : '◈ Diagnose with AI'}
                </button>
              </div>
            )}
            {inc.ai_analysis && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 5 }}>AI DIAGNOSIS</div>
                <pre style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: 'rgba(4,5,15,0.5)', padding: 10, borderRadius: 3, border: '1px solid var(--border-default)', maxHeight: 180, overflowY: 'auto', margin: 0 }}>
                  {inc.ai_analysis}
                </pre>
                {onAnalyze && (
                  <button onClick={() => onAnalyze(inc.id)} disabled={analyzingId === inc.id}
                    style={{ marginTop: 6, background: 'none', border: 'none', color: 'var(--text-dim)', fontSize: 10, cursor: 'pointer', fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
                    {analyzingId === inc.id ? 'Re-analyzing…' : '↻ Re-analyze'}
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
              {!inc.jira_key && onCreateJira && (
                <button className="wr-btn wr-btn--primary" onClick={() => onCreateJira(inc.id)} disabled={jiraLoading}
                  style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '8px' }}>
                  {jiraLoading ? 'Creating Ticket...' : 'Create Jira Ticket'}
                </button>
              )}
              {onUpdate && (
                <button className="wr-btn" onClick={() => openEdit(inc)}
                  style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '8px', background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)' }}>
                  ✎ Edit Incident
                </button>
              )}
              {onDelete && (
                <button className="wr-btn" onClick={() => setDeletingId(inc.id)}
                  style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '8px', background: 'transparent', border: '1px solid rgba(248,113,113,0.2)', color: 'var(--accent-red)' }}>
                  ✕ Delete
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
