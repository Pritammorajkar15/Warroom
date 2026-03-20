'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';

const MAIN_NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: '▣' },
  { id: 'warroom',   label: 'War Room',  icon: '⚡' },
  { id: 'incidents', label: 'Incidents',  icon: '▲' },
  { id: 'team',      label: 'Team',       icon: '⊙' },
  { id: 'timeline',  label: 'Timeline',   icon: '◷' },
  { id: 'history',   label: 'History',    icon: '◉' },
];

interface Props {
  activeTab: string;
  onTabChange: (tab: string) => void;
  hasActiveIncident?: boolean;
  activeCount?: number;
}

export default function Nav({ activeTab, onTabChange, hasActiveIncident, activeCount = 0 }: Props) {
  const router = useRouter();
  const [user, setUser] = useState<{ name: string; email: string; initials: string } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const email = session.user?.email || '';
      const meta = (session.user?.user_metadata as Record<string, string>) || {};
      const name = meta.full_name || meta.name || email.split('@')[0] || 'User';
      const initials = name.split(' ').map((n: string) => n[0]).slice(0, 2).join('').toUpperCase();
      setUser({ name, email, initials });
    });
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/auth');
  };

  return (
    <aside style={{
      width: 220,
      flexShrink: 0,
      background: 'rgba(6, 8, 22, 0.98)',
      borderRight: '1px solid var(--border-default)',
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      position: 'sticky',
      top: 0,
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
          background: hasActiveIncident ? 'var(--accent-red)' : 'var(--accent-green)',
          filter: hasActiveIncident
            ? 'drop-shadow(0 0 6px var(--accent-red))'
            : 'drop-shadow(0 0 4px var(--accent-green))',
          flexShrink: 0,
        }} />
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, color: 'var(--text-primary)' }}>
          WARROOM<span style={{ color: 'var(--accent-indigo)' }}>.ai</span>
        </span>
      </div>

      {/* Main Nav */}
      <nav style={{ flex: 1, padding: '10px 10px', overflowY: 'auto' }}>
        {MAIN_NAV.map(item => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '9px 12px', borderRadius: 6, marginBottom: 2,
                width: '100%', textAlign: 'left',
                background: isActive ? 'rgba(99,102,241,0.12)' : 'transparent',
                border: 'none',
                borderLeftWidth: 2,
                borderLeftStyle: 'solid',
                borderLeftColor: isActive ? 'var(--accent-indigo)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                fontSize: 13, fontWeight: isActive ? 600 : 400,
                fontFamily: 'inherit',
                cursor: 'pointer',
                transition: 'background 0.15s, color 0.15s',
              }}
            >
              <span style={{
                fontSize: 13, width: 18, textAlign: 'center', flexShrink: 0,
                color: isActive ? 'var(--accent-indigo-light)' : 'var(--text-dim)',
              }}>{item.icon}</span>
              {item.label}
              {item.id === 'warroom' && hasActiveIncident && (
                <span className="wr-dot-pulse" style={{
                  width: 5, height: 5, borderRadius: '50%',
                  background: 'var(--accent-red)',
                  display: 'inline-block',
                  marginLeft: 'auto',
                }} />
              )}
              {item.id === 'incidents' && activeCount > 0 && (
                <span style={{
                  marginLeft: 'auto',
                  fontSize: 9,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  background: 'rgba(248,113,113,0.15)',
                  color: 'var(--accent-red)',
                  padding: '1px 6px',
                  borderRadius: 8,
                  fontWeight: 600,
                }}>{activeCount}</span>
              )}
            </button>
          );
        })}

        <div style={{
          margin: '18px 0 8px', padding: '0 12px',
          fontSize: 9, fontFamily: 'var(--font-jetbrains-mono), monospace',
          color: 'var(--text-dim)', letterSpacing: 2, fontWeight: 600,
        }}>
          INTEGRATIONS
        </div>

        <button
          onClick={() => router.push('/dashboard/settings')}
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '9px 12px', borderRadius: 6, marginBottom: 2,
            width: '100%', textAlign: 'left',
            color: 'var(--text-dim)', fontSize: 13,
            background: 'transparent', border: 'none',
            fontFamily: 'inherit', cursor: 'pointer',
            transition: 'color 0.15s, background 0.15s',
          }}
        >
          <span style={{ fontSize: 13, width: 18, textAlign: 'center', flexShrink: 0 }}>⚙</span>
          Settings
        </button>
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
          <div style={{ overflow: 'hidden', flex: 1 }}>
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
          <button
            onClick={handleSignOut}
            title="Sign out"
            style={{
              background: 'none', border: 'none',
              color: 'var(--text-dim)',
              fontSize: 12, cursor: 'pointer',
              padding: 4,
              transition: 'color 0.15s',
            }}
          >
            ⎋
          </button>
        </div>
      )}
    </aside>
  );
}
