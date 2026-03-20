'use client';

import { useState, useMemo } from 'react';
import { TeamMember } from './TeamPanel';
import { Incident } from './IncidentList';

const BASE_SERVICES = ['gateway', 'auth', 'payments', 'users', 'notifs', 'db', 'cache', 'stripe'];
const ROLES = ['Fullstack Engineer', 'Backend Engineer', 'Frontend Engineer', 'DevOps Engineer', 'SRE', 'Platform Engineer', 'Staff Engineer', 'Engineering Manager'];
const STATUS_OPTIONS: TeamMember['status'][] = ['online', 'busy', 'offline'];

const STATUS_META: Record<string, { color: string; label: string; bg: string }> = {
  online:  { color: 'var(--accent-green)',  label: 'Online',  bg: 'rgba(52,211,153,0.1)'  },
  busy:    { color: 'var(--accent-amber)',   label: 'Busy',    bg: 'rgba(251,191,36,0.1)'  },
  offline: { color: 'var(--text-dim)',       label: 'Offline', bg: 'rgba(42,58,90,0.2)'    },
};

type SortKey = 'name-asc' | 'name-desc' | 'role' | 'services';

function initials(name: string) {
  return name.trim().split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

const EMPTY_FORM = { name: '', handle: '', role: ROLES[0], status: 'online' as TeamMember['status'], owns: [] as string[], description: '' };

interface Props {
  members: TeamMember[];
  assignedIds?: string[];
  incidents?: Incident[];
  activeIncident?: Incident | null;
  onAdd: (m: Omit<TeamMember, 'id' | 'avatar'>) => Promise<void>;
  onUpdate: (id: string, fields: Partial<TeamMember>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSelfAssign?: (memberId: string) => void;
  loading?: boolean;
}

export default function TeamManagement({ members, assignedIds = [], incidents = [], activeIncident = null, onAdd, onUpdate, onDelete, onSelfAssign, loading }: Props) {
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [customServiceInput, setCustomServiceInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // ── Filters ──────────────────────────────────
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TeamMember['status']>('all');
  const [sortKey, setSortKey] = useState<SortKey>('name-asc');

  const filtered = useMemo(() => {
    let list = [...members];
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(m =>
        m.name.toLowerCase().includes(q) ||
        m.handle.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q) ||
        m.owns.some(s => s.includes(q))
      );
    }
    if (statusFilter !== 'all') list = list.filter(m => m.status === statusFilter);
    list.sort((a, b) => {
      if (sortKey === 'name-asc') return a.name.localeCompare(b.name);
      if (sortKey === 'name-desc') return b.name.localeCompare(a.name);
      if (sortKey === 'role') return a.role.localeCompare(b.role);
      if (sortKey === 'services') return b.owns.length - a.owns.length;
      return 0;
    });
    return list;
  }, [members, search, statusFilter, sortKey]);

  // Incident counts per member
  const incidentCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    incidents.forEach(inc => {
      (inc.assigned_to || []).forEach(id => {
        map[id] = (map[id] || 0) + 1;
      });
    });
    return map;
  }, [incidents]);

  const openAdd = () => { setForm(EMPTY_FORM); setEditingId(null); setShowAdd(true); };
  const openEdit = (m: TeamMember) => {
    setForm({ name: m.name, handle: m.handle, role: m.role, status: m.status, owns: m.owns, description: m.description || '' });
    setEditingId(m.id);
    setShowAdd(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.handle.trim()) return;
    setSaving(true);
    try {
      if (editingId) await onUpdate(editingId, { ...form, avatar: initials(form.name) });
      else await onAdd(form);
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try { await onDelete(id); setSelectedId(null); }
    finally { setDeletingId(null); }
  };

  const handleStatusCycle = async (m: TeamMember, e: React.MouseEvent) => {
    e.stopPropagation();
    const idx = STATUS_OPTIONS.indexOf(m.status);
    await onUpdate(m.id, { status: STATUS_OPTIONS[(idx + 1) % STATUS_OPTIONS.length] });
  };

  // Merge base services with any custom services already owned by team members
  const allServices = useMemo(() => {
    const extra = members.flatMap(m => m.owns).filter(s => !BASE_SERVICES.includes(s));
    return [...BASE_SERVICES, ...Array.from(new Set(extra))];
  }, [members]);

  const addCustomService = (target: 'form' | 'selected') => {
    const svc = customServiceInput.trim().toLowerCase().replace(/\s+/g, '-');
    if (!svc || allServices.includes(svc)) { setCustomServiceInput(''); return; }
    if (target === 'form') {
      setForm(f => ({ ...f, owns: [...f.owns, svc] }));
    } else if (selected) {
      onUpdate(selected.id, { owns: [...selected.owns, svc] });
    }
    setCustomServiceInput('');
  };

  const selected = members.find(m => m.id === selectedId);
  const selectedIncidents = selected ? incidents.filter(inc => (inc.assigned_to || []).includes(selected.id)) : [];

  return (
    <div style={{ display: 'flex', gap: 16 }}>
      {/* ── Main panel ──────────────────────────── */}
      <div style={{ flex: 1, minWidth: 0 }}>

        {/* Header row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', fontWeight: 600, letterSpacing: 1.5, color: 'var(--text-secondary)' }}>
              ENGINEERING TEAM
            </span>
            <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', background: 'rgba(99,102,241,0.08)', padding: '2px 8px', borderRadius: 2 }}>
              {filtered.length}/{members.length}
            </span>
          </div>
          <button className="wr-btn wr-btn--primary" onClick={openAdd} style={{ fontSize: 11, padding: '6px 14px' }}>
            + Add Member
          </button>
        </div>

        {/* Search + filter + sort toolbar */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {/* Search */}
          <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
            <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)', fontSize: 11, pointerEvents: 'none' }}>⌕</span>
            <input
              className="wr-input"
              placeholder="Search name, role, service..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: 26, fontSize: 12, height: 34 }}
            />
          </div>

          {/* Status filter */}
          <div style={{ display: 'flex', gap: 4 }}>
            {(['all', 'online', 'busy', 'offline'] as const).map(s => {
              const active = statusFilter === s;
              const meta = s !== 'all' ? STATUS_META[s] : null;
              return (
                <button key={s} onClick={() => setStatusFilter(s)} style={{
                  fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace',
                  padding: '4px 10px', borderRadius: 3, cursor: 'pointer', height: 34,
                  background: active ? (meta ? meta.bg : 'rgba(99,102,241,0.1)') : 'transparent',
                  border: `1px solid ${active ? (meta ? meta.color : 'var(--accent-indigo)') : 'var(--border-default)'}`,
                  color: active ? (meta ? meta.color : 'var(--accent-indigo-light)') : 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', gap: 5,
                }}>
                  {meta && <span style={{ width: 5, height: 5, borderRadius: '50%', background: active ? meta.color : 'var(--text-dim)', display: 'inline-block' }} />}
                  {s === 'all' ? 'All' : STATUS_META[s].label}
                </button>
              );
            })}
          </div>

          {/* Sort */}
          <select
            value={sortKey}
            onChange={e => setSortKey(e.target.value as SortKey)}
            style={{
              background: 'rgba(4,5,15,0.6)', border: '1px solid var(--border-default)',
              borderRadius: 3, color: 'var(--text-muted)', padding: '4px 10px',
              fontFamily: 'var(--font-jetbrains-mono), monospace', fontSize: 10,
              outline: 'none', cursor: 'pointer', height: 34,
            }}
          >
            <option value="name-asc">Name A→Z</option>
            <option value="name-desc">Name Z→A</option>
            <option value="role">By Role</option>
            <option value="services">Most Services</option>
          </select>
        </div>

        {/* Status summary pills */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
          {STATUS_OPTIONS.map(s => {
            const count = members.filter(m => m.status === s).length;
            if (!count) return null;
            const st = STATUS_META[s];
            return (
              <span key={s} style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: st.color, background: st.bg, padding: '3px 10px', borderRadius: 20, display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 5, height: 5, borderRadius: '50%', background: st.color, display: 'inline-block' }} />
                {count} {st.label}
              </span>
            );
          })}
        </div>

        {/* Member grid */}
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', fontFamily: 'var(--font-jetbrains-mono), monospace', fontSize: 11, color: 'var(--text-dim)' }}>◈ Loading team...</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', fontFamily: 'var(--font-jetbrains-mono), monospace', fontSize: 11, color: 'var(--text-dim)' }}>
            {members.length === 0 ? 'No team members yet — click + Add Member' : 'No members match your filters'}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            {filtered.map(m => {
              const isAssigned = assignedIds.includes(m.id);
              const isSelected = selectedId === m.id;
              const st = STATUS_META[m.status];
              const incCount = incidentCountMap[m.id] || 0;
              const isRelevant = activeIncident
                ? m.owns.some(svc => (activeIncident.affected_services || []).includes(svc))
                : false;
              return (
                <div
                  key={m.id}
                  className="wr-panel wr-fade-in"
                  onClick={() => setSelectedId(isSelected ? null : m.id)}
                  style={{
                    padding: 16, cursor: 'pointer',
                    border: isSelected ? '1px solid var(--accent-indigo)' : isAssigned ? '1px solid rgba(248,113,113,0.3)' : '1px solid var(--border-default)',
                    transition: 'border 0.2s ease, box-shadow 0.2s ease',
                    boxShadow: isSelected ? '0 0 0 1px rgba(99,102,241,0.2)' : 'none',
                  }}
                >
                  {/* Top row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: '50%',
                      background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.2)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 13, fontWeight: 700, color: 'var(--accent-indigo-light)',
                      fontFamily: 'var(--font-jetbrains-mono), monospace', flexShrink: 0,
                      filter: isAssigned ? 'drop-shadow(0 0 8px rgba(248,113,113,0.4))' : 'none',
                    }}>{m.avatar}</div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.name}</span>
                        {isAssigned && (
                          <span className="wr-badge-blink" style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', padding: '1px 5px', borderRadius: 2, border: '1px solid rgba(248,113,113,0.2)', flexShrink: 0 }}>
                            ACTIVE
                          </span>
                        )}
                        {isAssigned && isRelevant && (
                          <span style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-amber)', background: 'rgba(251,191,36,0.08)', padding: '1px 5px', borderRadius: 2, border: '1px solid rgba(251,191,36,0.2)', flexShrink: 0 }}>
                            RELEVANT
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.role}</div>
                    </div>

                    {/* Status pill */}
                    <button onClick={e => handleStatusCycle(m, e)} title="Click to cycle status" style={{
                      background: st.bg, border: `1px solid ${st.color}40`, borderRadius: 20,
                      padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', flexShrink: 0,
                    }}>
                      <span style={{ width: 5, height: 5, borderRadius: '50%', background: st.color, display: 'inline-block' }} />
                      <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: st.color }}>{st.label}</span>
                    </button>
                  </div>

                  {/* Handle + incident count */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)' }}>@{m.handle}</span>
                    {incCount > 0 && (
                      <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-amber)', background: 'rgba(251,191,36,0.08)', padding: '2px 6px', borderRadius: 2 }}>
                        {incCount} incident{incCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  {/* Owned services */}
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                    {m.owns.length === 0
                      ? <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)' }}>No services assigned</span>
                      : m.owns.map(svc => (
                        <span key={svc} style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo-light)', background: 'rgba(99,102,241,0.08)', padding: '2px 6px', borderRadius: 2, border: '1px solid rgba(99,102,241,0.15)' }}>
                          {svc}
                        </span>
                      ))
                    }
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', gap: 6 }} onClick={e => e.stopPropagation()}>
                    <button className="wr-btn" onClick={() => openEdit(m)} style={{ fontSize: 10, padding: '4px 10px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', color: 'var(--accent-indigo-light)' }}>Edit</button>
                    <button className="wr-btn" onClick={() => handleDelete(m.id)} disabled={deletingId === m.id} style={{ fontSize: 10, padding: '4px 10px', background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.15)', color: 'var(--accent-red)' }}>
                      {deletingId === m.id ? '...' : 'Remove'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Detail sidebar ───────────────────────── */}
      {selected && (
        <div className="wr-panel" style={{ width: 300, padding: 20, alignSelf: 'flex-start', position: 'sticky', top: 64, flexShrink: 0 }}>
          <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', letterSpacing: 1.5, marginBottom: 14, display: 'flex', justifyContent: 'space-between' }}>
            <span>MEMBER DETAIL</span>
            <button onClick={() => setSelectedId(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 12 }}>✕</button>
          </div>

          {/* Avatar + name */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <div style={{
              width: 56, height: 56, borderRadius: '50%',
              background: 'rgba(99,102,241,0.12)', border: '2px solid rgba(99,102,241,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18, fontWeight: 700, color: 'var(--accent-indigo-light)',
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              filter: 'drop-shadow(0 0 10px rgba(99,102,241,0.3))',
            }}>{selected.avatar}</div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{selected.name}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{selected.role}</div>
              <div style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', marginTop: 2 }}>@{selected.handle}</div>
            </div>
          </div>

          {/* Incident stats */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
            {[
              { label: 'TOTAL', value: selectedIncidents.length, color: 'var(--accent-indigo-light)' },
              { label: 'ACTIVE', value: selectedIncidents.filter(i => i.status === 'triggered' || i.status === 'investigating').length, color: 'var(--accent-red)' },
              { label: 'RESOLVED', value: selectedIncidents.filter(i => i.status === 'resolved').length, color: 'var(--accent-green)' },
              { label: 'P0s', value: selectedIncidents.filter(i => i.severity === 'P0').length, color: 'var(--accent-amber)' },
            ].map(stat => (
              <div key={stat.label} style={{ background: 'rgba(4,5,15,0.5)', border: '1px solid var(--border-default)', borderRadius: 3, padding: '8px 10px', textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--font-jetbrains-mono), monospace', color: stat.color }}>{stat.value}</div>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1 }}>{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Status selector */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>STATUS</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {STATUS_OPTIONS.map(s => {
                const st = STATUS_META[s];
                const active = selected.status === s;
                return (
                  <button key={s} onClick={() => onUpdate(selected.id, { status: s })} style={{
                    flex: 1, padding: '6px 0', borderRadius: 3, cursor: 'pointer', fontSize: 9,
                    fontFamily: 'var(--font-jetbrains-mono), monospace',
                    background: active ? st.bg : 'transparent',
                    border: `1px solid ${active ? st.color : 'var(--border-default)'}`,
                    color: active ? st.color : 'var(--text-dim)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                  }}>
                    <span style={{ width: 5, height: 5, borderRadius: '50%', background: active ? st.color : 'var(--text-dim)', display: 'inline-block' }} />
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Service ownership toggles */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>OWNS SERVICES</div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {allServices.map(svc => {
                const owned = selected.owns.includes(svc);
                return (
                  <button key={svc} onClick={() => onUpdate(selected.id, { owns: owned ? selected.owns.filter(o => o !== svc) : [...selected.owns, svc] })} style={{
                    fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
                    padding: '3px 8px', borderRadius: 2, cursor: 'pointer',
                    background: owned ? 'rgba(99,102,241,0.12)' : 'transparent',
                    border: `1px solid ${owned ? 'rgba(99,102,241,0.35)' : 'var(--border-default)'}`,
                    color: owned ? 'var(--accent-indigo-light)' : 'var(--text-dim)',
                    transition: 'all 0.15s ease',
                  }}>{svc}</button>
                );
              })}
            </div>
            {/* Add custom service */}
            <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
              <input
                className="wr-input"
                placeholder="add custom service…"
                value={customServiceInput}
                onChange={e => setCustomServiceInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addCustomService('selected')}
                style={{ flex: 1, fontSize: 10, height: 28, padding: '0 8px' }}
              />
              <button onClick={() => addCustomService('selected')} style={{ fontSize: 10, padding: '4px 8px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 2, color: 'var(--accent-indigo-light)', cursor: 'pointer' }}>+ Add</button>
            </div>
          </div>

          {/* Job responsibilities */}
          {selected.description && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>RESPONSIBILITIES</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.6, background: 'rgba(4,5,15,0.4)', border: '1px solid var(--border-default)', borderRadius: 3, padding: '8px 10px' }}>
                {selected.description}
              </div>
            </div>
          )}

          {/* Recent incidents */}
          {selectedIncidents.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>RECENT INCIDENTS</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 140, overflowY: 'auto' }}>
                {selectedIncidents.slice(0, 5).map(inc => (
                  <div key={inc.id} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '5px 8px', background: 'rgba(4,5,15,0.5)', borderRadius: 3, border: '1px solid var(--border-default)' }}>
                    <span style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: inc.severity === 'P0' ? 'var(--accent-red)' : 'var(--accent-amber)', flexShrink: 0 }}>{inc.severity}</span>
                    <span style={{ fontSize: 10, color: 'var(--text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inc.title}</span>
                    <span style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: inc.status === 'resolved' ? 'var(--accent-green)' : 'var(--accent-red)', flexShrink: 0 }}>
                      {inc.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active incident status */}
          {activeIncident && (() => {
            const isAssignedToActive = assignedIds.includes(selected.id);
            const isRelevantToActive = selected.owns.some(svc => (activeIncident.affected_services || []).includes(svc));
            return (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', letterSpacing: 1, marginBottom: 6 }}>ACTIVE INCIDENT</div>
                <div style={{ padding: '8px 10px', background: 'rgba(4,5,15,0.5)', border: '1px solid var(--border-default)', borderRadius: 3, marginBottom: 8 }}>
                  <div style={{ fontSize: 10, color: 'var(--accent-red)', fontWeight: 600, marginBottom: 2 }}>{activeIncident.severity} — {activeIncident.title.slice(0, 50)}{activeIncident.title.length > 50 ? '…' : ''}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                    {isAssignedToActive ? (
                      <span className="wr-badge-blink" style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-red)', background: 'rgba(248,113,113,0.1)', padding: '2px 7px', borderRadius: 2, border: '1px solid rgba(248,113,113,0.2)' }}>▲ RESPONDING</span>
                    ) : (
                      <span style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', background: 'rgba(255,255,255,0.04)', padding: '2px 7px', borderRadius: 2 }}>NOT ASSIGNED</span>
                    )}
                    {isRelevantToActive ? (
                      <span style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-amber)', background: 'rgba(251,191,36,0.08)', padding: '2px 7px', borderRadius: 2, border: '1px solid rgba(251,191,36,0.2)' }}>
                        ✓ OWNS AFFECTED SERVICES
                      </span>
                    ) : (
                      <span style={{ fontSize: 8, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-dim)', background: 'rgba(255,255,255,0.04)', padding: '2px 7px', borderRadius: 2 }}>NO SERVICE OVERLAP</span>
                    )}
                  </div>
                </div>
                {!isAssignedToActive && onSelfAssign && (
                  <button
                    className="wr-btn wr-btn--primary"
                    onClick={() => onSelfAssign(selected.id)}
                    style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '7px', marginBottom: 0 }}
                  >
                    + Assign to This Incident
                  </button>
                )}
              </div>
            );
          })()}

          <button className="wr-btn wr-btn--primary" onClick={() => openEdit(selected)} style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '8px', marginBottom: 8 }}>
            Edit Member
          </button>
          <button className="wr-btn wr-btn--danger" onClick={() => handleDelete(selected.id)} style={{ width: '100%', justifyContent: 'center', fontSize: 11, padding: '8px' }}>
            Remove Member
          </button>
        </div>
      )}

      {/* ── Add / Edit Modal ─────────────────────── */}
      {showAdd && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(4,5,15,0.85)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          onClick={() => setShowAdd(false)}>
          <div className="wr-panel" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, padding: 28, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{editingId ? 'Edit Member' : 'Add Team Member'}</span>
              <button onClick={() => setShowAdd(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 16 }}>✕</button>
            </div>

            {/* Avatar preview */}
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
              <div style={{
                width: 52, height: 52, borderRadius: '50%',
                background: 'rgba(99,102,241,0.12)', border: '2px solid rgba(99,102,241,0.3)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 16, fontWeight: 700, color: 'var(--accent-indigo-light)',
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                filter: 'drop-shadow(0 0 8px rgba(99,102,241,0.3))',
              }}>
                {form.name ? initials(form.name) : '??'}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 5, fontFamily: 'var(--font-jetbrains-mono), monospace', letterSpacing: 1 }}>FULL NAME *</label>
                <input className="wr-input" placeholder="e.g. Riya Sharma" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 5, fontFamily: 'var(--font-jetbrains-mono), monospace', letterSpacing: 1 }}>HANDLE *</label>
                <input className="wr-input" placeholder="e.g. riya.s" value={form.handle} onChange={e => setForm(f => ({ ...f, handle: e.target.value.toLowerCase().replace(/\s/g, '.') }))} />
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 5, fontFamily: 'var(--font-jetbrains-mono), monospace', letterSpacing: 1 }}>ROLE</label>
                <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                  style={{ width: '100%', background: 'rgba(4,5,15,0.6)', border: '1px solid var(--border-default)', borderRadius: 3, color: 'var(--text-primary)', padding: '10px 14px', fontFamily: 'var(--font-syne), system-ui, sans-serif', fontSize: 14, outline: 'none' }}>
                  {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 5, fontFamily: 'var(--font-jetbrains-mono), monospace', letterSpacing: 1 }}>STATUS</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {STATUS_OPTIONS.map(s => {
                    const st = STATUS_META[s]; const active = form.status === s;
                    return (
                      <button key={s} onClick={() => setForm(f => ({ ...f, status: s }))} style={{
                        flex: 1, padding: '8px', borderRadius: 3, cursor: 'pointer', fontSize: 11,
                        fontFamily: 'var(--font-jetbrains-mono), monospace',
                        background: active ? st.bg : 'transparent',
                        border: `1px solid ${active ? st.color : 'var(--border-default)'}`,
                        color: active ? st.color : 'var(--text-muted)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                      }}>
                        <span style={{ width: 5, height: 5, borderRadius: '50%', background: active ? st.color : 'var(--text-dim)', display: 'inline-block' }} />
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 5, fontFamily: 'var(--font-jetbrains-mono), monospace', letterSpacing: 1 }}>OWNS SERVICES</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {allServices.map(svc => {
                    const owned = form.owns.includes(svc);
                    return (
                      <button key={svc} onClick={() => setForm(f => ({ ...f, owns: owned ? f.owns.filter(o => o !== svc) : [...f.owns, svc] }))} style={{
                        fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace',
                        padding: '4px 10px', borderRadius: 2, cursor: 'pointer',
                        background: owned ? 'rgba(99,102,241,0.12)' : 'transparent',
                        border: `1px solid ${owned ? 'rgba(99,102,241,0.4)' : 'var(--border-default)'}`,
                        color: owned ? 'var(--accent-indigo-light)' : 'var(--text-muted)',
                        transition: 'all 0.15s ease',
                      }}>{svc}</button>
                    );
                  })}
                </div>
                {/* Add custom service to this member's form */}
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input
                    className="wr-input"
                    placeholder="add custom service…"
                    value={customServiceInput}
                    onChange={e => setCustomServiceInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addCustomService('form')}
                    style={{ flex: 1, fontSize: 12, height: 32 }}
                  />
                  <button onClick={() => addCustomService('form')} style={{ fontSize: 11, padding: '0 12px', background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.2)', borderRadius: 3, color: 'var(--accent-indigo-light)', cursor: 'pointer' }}>+ Add</button>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block', marginBottom: 5, fontFamily: 'var(--font-jetbrains-mono), monospace', letterSpacing: 1 }}>JOB RESPONSIBILITIES</label>
                <textarea
                  className="wr-input"
                  rows={3}
                  placeholder="e.g. Owns payment infrastructure, on-call for Stripe + DB. Contact via Slack @handle for billing issues."
                  value={form.description}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  style={{ resize: 'vertical', minHeight: 72, lineHeight: 1.5, fontSize: 13 }}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <button className="wr-btn" onClick={() => setShowAdd(false)} style={{ flex: 1, justifyContent: 'center', background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-muted)', padding: '10px' }}>Cancel</button>
                <button className="wr-btn wr-btn--primary" onClick={handleSave} disabled={saving || !form.name.trim() || !form.handle.trim()} style={{ flex: 2, justifyContent: 'center', padding: '10px' }}>
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Member'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
