'use client';

import { useMemo } from 'react';

export interface ServiceHealth {
  gateway: number;
  auth: number;
  payments: number;
  users: number;
  notifs: number;
  db: number;
  cache: number;
  stripe: number;
}

const NODES: { slug: keyof ServiceHealth; label: string; x: number; y: number }[] = [
  { slug: 'gateway', label: 'API Gateway', x: 300, y: 145 },
  { slug: 'auth', label: 'Auth Service', x: 160, y: 75 },
  { slug: 'payments', label: 'Payments', x: 160, y: 215 },
  { slug: 'users', label: 'Users Service', x: 440, y: 75 },
  { slug: 'notifs', label: 'Notifications', x: 440, y: 215 },
  { slug: 'db', label: 'Database', x: 75, y: 145 },
  { slug: 'cache', label: 'Redis Cache', x: 300, y: 265 },
  { slug: 'stripe', label: 'Stripe', x: 525, y: 145 },
];

const EDGES: [keyof ServiceHealth, keyof ServiceHealth][] = [
  ['gateway', 'auth'],
  ['gateway', 'payments'],
  ['gateway', 'users'],
  ['gateway', 'notifs'],
  ['auth', 'db'],
  ['payments', 'db'],
  ['payments', 'stripe'],
  ['users', 'cache'],
  ['notifs', 'cache'],
];

function hpColor(hp: number): string {
  if (hp > 70) return 'var(--accent-green)';
  if (hp > 30) return 'var(--accent-amber)';
  return 'var(--accent-red)';
}

function hpGlow(hp: number): string {
  if (hp > 70) return 'drop-shadow(0 0 5px rgba(52,211,153,0.6))';
  if (hp > 30) return 'drop-shadow(0 0 8px rgba(251,191,36,0.6))';
  return 'drop-shadow(0 0 14px rgba(248,113,113,0.7))';
}

function hpColorRaw(hp: number): string {
  if (hp > 70) return '52,211,153';
  if (hp > 30) return '251,191,36';
  return '248,113,113';
}

interface Props {
  services: ServiceHealth;
  mini?: boolean;
}

export default function ServiceTopology({ services, mini }: Props) {
  const nodeMap = useMemo(() => {
    const m: Record<string, { x: number; y: number }> = {};
    NODES.forEach((n) => (m[n.slug] = { x: n.x, y: n.y }));
    return m;
  }, []);

  return (
    <div>
      <svg
        viewBox="0 0 600 290"
        style={{ width: '100%', height: 'auto' }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {NODES.map((node) => {
            const hp = services[node.slug];
            const rgb = hpColorRaw(hp);
            return (
              <filter key={`glow-${node.slug}`} id={`glow-${node.slug}`} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur in="SourceGraphic" stdDeviation={hp > 70 ? 2 : hp > 30 ? 3 : 5} />
                <feColorMatrix
                  values={`0 0 0 0 ${parseInt(rgb.split(',')[0]) / 255}
                           0 0 0 0 ${parseInt(rgb.split(',')[1]) / 255}
                           0 0 0 0 ${parseInt(rgb.split(',')[2]) / 255}
                           0 0 0 ${hp > 70 ? 0.4 : hp > 30 ? 0.5 : 0.7} 0`}
                />
              </filter>
            );
          })}
        </defs>

        {/* Edges */}
        {EDGES.map(([from, to]) => {
          const a = nodeMap[from];
          const b = nodeMap[to];
          const hpFrom = services[from];
          const hpTo = services[to];
          const degraded = hpFrom < 70 || hpTo < 70;
          const critical = hpFrom < 30 || hpTo < 30;
          const edgeColor = critical
            ? 'rgba(248,113,113,0.4)'
            : degraded
            ? 'rgba(251,191,36,0.25)'
            : 'rgba(99,102,241,0.15)';

          return (
            <g key={`${from}-${to}`}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={edgeColor}
                strokeWidth={degraded ? 1.5 : 1}
                strokeDasharray={degraded ? '5 3' : 'none'}
              >
                {degraded && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="0"
                    to="-16"
                    dur="1s"
                    repeatCount="indefinite"
                  />
                )}
              </line>
            </g>
          );
        })}

        {/* Nodes */}
        {NODES.map((node) => {
          const hp = services[node.slug];
          const color = hpColor(hp);

          return (
            <g key={node.slug} style={{ filter: hpGlow(hp) }}>
              {/* Critical pulse rings */}
              {hp < 30 && !mini && (
                <>
                  <circle cx={node.x} cy={node.y} r={22} fill="none" stroke={color} strokeWidth={1}>
                    <animate attributeName="r" from="22" to="38" dur="1.3s" repeatCount="indefinite" />
                    <animate attributeName="opacity" from="0.6" to="0" dur="1.3s" repeatCount="indefinite" />
                  </circle>
                  <circle cx={node.x} cy={node.y} r={22} fill="none" stroke={color} strokeWidth={0.5}>
                    <animate attributeName="r" from="22" to="44" dur="1.3s" begin="0.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" from="0.4" to="0" dur="1.3s" begin="0.4s" repeatCount="indefinite" />
                  </circle>
                </>
              )}

              {/* Node circle */}
              <circle
                cx={node.x}
                cy={node.y}
                r={22}
                fill="rgba(6,8,18,0.97)"
                stroke={color}
                strokeWidth={1.5}
              />

              {/* Service name */}
              <text
                x={node.x}
                y={node.y - 4}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize={mini ? 5.5 : 6.5}
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                {node.label}
              </text>

              {/* HP percentage */}
              <text
                x={node.x}
                y={node.y + 9}
                textAnchor="middle"
                fill={color}
                fontSize={mini ? 7.5 : 9}
                fontWeight={700}
                fontFamily="var(--font-jetbrains-mono), monospace"
              >
                {hp}%
              </text>
            </g>
          );
        })}
      </svg>

      {/* HP bar row */}
      {!mini && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '6px 12px',
          marginTop: 8,
          padding: '0 4px',
        }}>
          {NODES.map((node) => {
            const hp = services[node.slug];
            const color = hpColor(hp);
            return (
              <div key={node.slug} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  fontSize: 10,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  color: 'var(--text-muted)',
                  width: 52,
                  flexShrink: 0,
                }}>
                  {node.slug}
                </span>
                <div style={{
                  flex: 1,
                  height: 4,
                  background: 'rgba(99,102,241,0.08)',
                  borderRadius: 2,
                  overflow: 'hidden',
                }}>
                  <div style={{
                    width: `${hp}%`,
                    height: '100%',
                    background: color,
                    borderRadius: 2,
                    transition: 'width 1.2s ease, background 1.2s ease',
                  }} />
                </div>
                <span style={{
                  fontSize: 10,
                  fontFamily: 'var(--font-jetbrains-mono), monospace',
                  color,
                  width: 28,
                  textAlign: 'right',
                }}>
                  {hp}%
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
