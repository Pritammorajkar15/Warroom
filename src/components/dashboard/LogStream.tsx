'use client';

import { useEffect, useRef, useState } from 'react';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'CRITICAL' | 'ERROR' | 'WARN' | 'INFO' | 'SUCCESS';
  service: string;
  message: string;
  source?: 'simulated' | 'live';
}

const LEVEL_COLORS: Record<string, string> = {
  CRITICAL: '#f87171',
  ERROR: '#fb923c',
  WARN: '#fbbf24',
  INFO: '#60a5fa',
  SUCCESS: '#34d399',
};

const LEVEL_BG: Record<string, string> = {
  CRITICAL: 'rgba(248,113,113,0.06)',
  ERROR: 'rgba(251,146,60,0.05)',
  WARN: 'rgba(251,191,36,0.04)',
  INFO: 'transparent',
  SUCCESS: 'rgba(52,211,153,0.05)',
};

interface Props {
  logs: LogEntry[];
  isLive?: boolean;
  height?: number;
  activeIncidentTitle?: string | null;
}

export default function LogStream({ logs, isLive, height = 340, activeIncidentTitle }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<string>('ALL');
  const [autoScroll, setAutoScroll] = useState(true);

  const LEVELS = ['ALL', 'CRITICAL', 'ERROR', 'WARN', 'INFO'];
  const filtered = filter === 'ALL' ? logs : logs.filter((l) => l.level === filter);

  useEffect(() => {
    if (autoScroll && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setAutoScroll(atBottom);
  };

  return (
    <div className="wr-panel" style={{ padding: '0', display: 'flex', flexDirection: 'column' }}>
      {/* Header bar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '8px 14px',
        borderBottom: '1px solid var(--border-default)',
        background: 'rgba(4,5,15,0.4)',
        borderRadius: '4px 4px 0 0',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* Terminal dots */}
          <div style={{ display: 'flex', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f87171', display: 'inline-block', opacity: 0.7 }} />
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#fbbf24', display: 'inline-block', opacity: 0.7 }} />
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#34d399', display: 'inline-block', opacity: 0.7 }} />
          </div>
          <span style={{
            fontSize: 11,
            fontFamily: 'var(--font-jetbrains-mono), monospace',
            fontWeight: 600,
            letterSpacing: 1.5,
            color: 'var(--text-secondary)',
          }}>
            EVENT LOG
          </span>
          {activeIncidentTitle ? (
            <span style={{
              fontSize: 9,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-red)',
              background: 'rgba(248,113,113,0.08)',
              border: '1px solid rgba(248,113,113,0.2)',
              padding: '2px 8px',
              borderRadius: 2,
              maxWidth: 260,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}>
              ▲ {activeIncidentTitle}
            </span>
          ) : (
            <span style={{
              fontSize: 9,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--text-dim)',
              background: 'rgba(255,255,255,0.04)',
              padding: '1px 6px',
              borderRadius: 2,
            }}>
              {filtered.length} / {logs.length}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Level filter */}
          <div style={{ display: 'flex', gap: 2 }}>
            {LEVELS.map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFilter(lvl)}
                style={{
                  background: filter === lvl ? 'rgba(99,102,241,0.15)' : 'none',
                  border: filter === lvl ? '1px solid rgba(99,102,241,0.3)' : '1px solid transparent',
                  color: filter === lvl ? 'var(--accent-indigo-light)' : 'var(--text-dim)',
                  fontSize: 9,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  padding: '2px 6px',
                  borderRadius: 2,
                  cursor: 'pointer',
                }}
              >
                {lvl}
              </button>
            ))}
          </div>

          {isLive ? (
            <span style={{
              fontSize: 9,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-green)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}>
              <span className="wr-dot-pulse" style={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                background: 'var(--accent-green)',
                display: 'inline-block',
              }} />
              LIVE
            </span>
          ) : (
            <span style={{
              fontSize: 9,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--text-dim)',
            }}>
              SIMULATED
            </span>
          )}
        </div>
      </div>

      {/* Log entries */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        style={{
          height,
          overflowY: 'auto',
          fontFamily: 'var(--font-jetbrains-mono), monospace',
          fontSize: 12.5,
          lineHeight: 1.8,
          background: 'rgba(2,3,10,0.6)',
          borderRadius: '0 0 4px 4px',
          padding: '6px 0',
        }}
      >
        {filtered.length === 0 && (
          <div style={{ color: 'var(--text-dim)', padding: '40px 0', textAlign: 'center', fontSize: 10 }}>
            {logs.length === 0
              ? 'No events yet — trigger an incident or connect your app'
              : `No ${filter} events`}
          </div>
        )}
        {filtered.map((log) => (
          <div
            key={log.id}
            className="wr-fade-in"
            style={{
              display: 'flex',
              gap: 0,
              padding: '1px 14px',
              background: LEVEL_BG[log.level] || 'transparent',
              borderLeft: log.level === 'CRITICAL' || log.level === 'ERROR'
                ? `2px solid ${LEVEL_COLORS[log.level]}40`
                : '2px solid transparent',
            }}
          >
            <span style={{ color: 'var(--text-dim)', flexShrink: 0, marginRight: 10, userSelect: 'none' }}>
              {log.timestamp}
            </span>
            <span style={{
              color: LEVEL_COLORS[log.level] || 'var(--text-muted)',
              fontWeight: 700,
              flexShrink: 0,
              minWidth: 68,
              marginRight: 8,
            }}>
              {log.level}
            </span>
            <span style={{ color: 'var(--accent-indigo-light)', flexShrink: 0, marginRight: 6, opacity: 0.8 }}>
              {log.service}
            </span>
            <span style={{ color: 'var(--text-dim)', marginRight: 6, flexShrink: 0 }}>›</span>
            <span style={{ color: log.level === 'CRITICAL' ? '#fca5a5' : log.level === 'ERROR' ? '#fdba74' : 'var(--text-secondary)' }}>
              {log.message}
            </span>
            {log.source === 'live' && (
              <span style={{ marginLeft: 8, fontSize: 8, color: 'var(--accent-green)', opacity: 0.6, alignSelf: 'center', flexShrink: 0 }}>
                ● live
              </span>
            )}
          </div>
        ))}
        {!autoScroll && (
          <div style={{ textAlign: 'center', padding: '4px 0' }}>
            <button
              onClick={() => {
                setAutoScroll(true);
                if (containerRef.current) containerRef.current.scrollTop = containerRef.current.scrollHeight;
              }}
              style={{
                background: 'rgba(99,102,241,0.1)',
                border: '1px solid rgba(99,102,241,0.2)',
                color: 'var(--accent-indigo-light)',
                fontSize: 9,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                padding: '3px 10px',
                borderRadius: 2,
                cursor: 'pointer',
              }}
            >
              ↓ scroll to latest
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
