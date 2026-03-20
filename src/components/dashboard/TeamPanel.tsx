'use client';

export interface TeamMember {
  id: string;
  name: string;
  handle: string;
  role: string;
  avatar: string;
  status: 'online' | 'busy' | 'offline';
  owns: string[];
  description?: string; // job responsibilities / expertise notes
}

const STATUS_COLORS: Record<string, string> = {
  online: 'var(--accent-green)',
  busy: 'var(--accent-amber)',
  offline: 'var(--text-dim)',
};

interface Props {
  members: TeamMember[];
  assignedIds?: string[];
  onAssign?: (memberId: string) => void;
  compact?: boolean;
  selectedId?: string | null;
  onSelect?: (memberId: string) => void;
}

export default function TeamPanel({ members, assignedIds = [], compact, selectedId, onSelect }: Props) {
  if (compact) {
    return (
      <div className="wr-panel" style={{ padding: '10px 14px' }}>
        <div style={{
          fontSize: 11,
          fontFamily: 'var(--font-jetbrains-mono), monospace',
          fontWeight: 600,
          letterSpacing: 1.5,
          color: 'var(--text-secondary)',
          marginBottom: 10,
        }}>
          RESPONSE TEAM
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {members.map((m) => {
            const isAssigned = assignedIds.includes(m.id);
            return (
              <div key={m.id} style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '5px 8px',
                borderRadius: 3,
                background: isAssigned ? 'rgba(99,102,241,0.08)' : 'transparent',
                border: isAssigned ? '1px solid rgba(99,102,241,0.2)' : '1px solid transparent',
              }}>
                <div style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: 'rgba(99,102,241,0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 9,
                  fontWeight: 700,
                  color: 'var(--accent-indigo-light)',
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  flexShrink: 0,
                }}>
                  {m.avatar}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {m.name}
                    {isAssigned && (
                      <span className="wr-badge-blink" style={{
                        fontSize: 8,
                        fontFamily: 'var(--font-jetbrains-mono), monospace',
                        color: 'var(--accent-red)',
                        background: 'rgba(248,113,113,0.1)',
                        padding: '1px 5px',
                        borderRadius: 2,
                      }}>
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <div style={{
                    fontSize: 9,
                    fontFamily: 'var(--font-jetbrains-mono), monospace',
                    color: 'var(--text-muted)',
                  }}>
                    {m.owns.join(', ')}
                  </div>
                </div>
                <div style={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: STATUS_COLORS[m.status],
                  flexShrink: 0,
                }} />
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Full team cards view
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
      {members.map((m) => {
        const isAssigned = assignedIds.includes(m.id);
        const isSelected = selectedId === m.id;
        return (
          <div
            key={m.id}
            className="wr-panel"
            onClick={() => onSelect?.(m.id)}
            style={{
              padding: 16,
              cursor: onSelect ? 'pointer' : 'default',
              border: isSelected
                ? '1px solid var(--accent-indigo)'
                : isAssigned
                ? '1px solid rgba(248,113,113,0.3)'
                : '1px solid var(--border-default)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <div style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'rgba(99,102,241,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                fontWeight: 700,
                color: 'var(--accent-indigo-light)',
                fontFamily: 'var(--font-jetbrains-mono), monospace',
              }}>
                {m.avatar}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                  {m.name}
                  {isAssigned && (
                    <span className="wr-badge-blink" style={{
                      fontSize: 9,
                      fontFamily: 'var(--font-jetbrains-mono), monospace',
                      color: 'var(--accent-red)',
                      background: 'rgba(248,113,113,0.1)',
                      padding: '2px 6px',
                      borderRadius: 2,
                      border: '1px solid rgba(248,113,113,0.2)',
                    }}>
                      ACTIVE
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.role}</div>
              </div>
              <div style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: STATUS_COLORS[m.status],
                filter: m.status === 'online' ? 'drop-shadow(0 0 4px rgba(52,211,153,0.5))' : 'none',
              }} />
            </div>
            <div style={{
              fontSize: 10,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--text-muted)',
              marginBottom: 4,
            }}>
              @{m.handle}
            </div>
            <div style={{
              fontSize: 10,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--text-dim)',
            }}>
              owns: {m.owns.join(', ')}
            </div>
          </div>
        );
      })}
    </div>
  );
}
