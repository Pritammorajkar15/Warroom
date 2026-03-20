'use client';

const STATS = [
  { value: '94%', label: 'Faster root cause' },
  { value: '2min', label: 'Average resolution' },
  { value: '3am', label: 'No more panicked calls' },
  { value: '100%', label: 'Auto-documented' },
];

const FEATURES = [
  { icon: '◈', title: 'AI Root Cause Analysis', desc: 'Claude traces the cascade chain across all services in seconds, not hours. No more war rooms with 15 people guessing.' },
  { icon: '⚡', title: 'Live Service Topology', desc: 'Real-time SVG map showing health scores, latency, and dependency chains. See exactly which services are degraded.' },
  { icon: '👥', title: 'Ownership-Based Assignment', desc: 'Auto-assigns the right engineer based on service ownership. No more "who owns this?" at 3am.' },
  { icon: '🔗', title: 'Jira Integration', desc: 'One-click Jira ticket creation with full AI analysis, root cause, and resolution steps pre-filled.' },
  { icon: '📋', title: 'AI Post-Mortems', desc: 'Auto-generated post-mortem drafts with timeline, root cause, impact analysis, and action items.' },
  { icon: '📊', title: 'Dual Stakeholder Updates', desc: 'Technical analysis for engineers + plain English summary for leadership, auto-generated simultaneously.' },
];

export default function Features() {
  return (
    <section id="features" style={{ padding: '72px 20px', maxWidth: 1100, margin: '0 auto' }}>
      {/* Stats */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 16,
        marginBottom: 72,
      }}>
        {STATS.map((s) => (
          <div key={s.label} className="wr-panel" style={{
            padding: '32px 24px',
            textAlign: 'center',
          }}>
            <div style={{
              fontSize: 42,
              fontWeight: 800,
              color: 'var(--accent-indigo-light)',
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              marginBottom: 8,
              lineHeight: 1,
            }}>
              {s.value}
            </div>
            <div style={{ fontSize: 15, color: 'var(--text-muted)', fontWeight: 500 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Section heading */}
      <div style={{ textAlign: 'center', marginBottom: 48 }}>
        <h2 style={{ fontSize: 40, fontWeight: 700, marginBottom: 14, lineHeight: 1.15 }}>
          Everything you need during an incident
        </h2>
        <p style={{ fontSize: 18, color: 'var(--text-muted)', maxWidth: 520, margin: '0 auto', lineHeight: 1.6 }}>
          One platform to detect, diagnose, assign, and resolve — powered by AI.
        </p>
      </div>

      {/* Feature grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 20,
      }}>
        {FEATURES.map((f) => (
          <div key={f.title} className="wr-panel" style={{ padding: '28px 24px' }}>
            <div style={{
              fontSize: 28,
              marginBottom: 14,
              filter: 'drop-shadow(0 0 10px rgba(99,102,241,0.4))',
            }}>
              {f.icon}
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>{f.title}</h3>
            <p style={{ fontSize: 15, color: 'var(--text-muted)', lineHeight: 1.65, margin: 0 }}>{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
