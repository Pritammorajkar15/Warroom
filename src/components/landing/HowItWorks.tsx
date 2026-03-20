'use client';

const STEPS = [
  { num: '01', icon: '⚡', title: 'Detect', desc: 'War Room monitors your services 24/7. When anomalies cross your threshold, we catch it before your users do.' },
  { num: '02', icon: '◈', title: 'Analyze', desc: 'AI traces the root cause chain across all services — no more jumping between Datadog, Sentry, and CloudWatch.' },
  { num: '03', icon: '👥', title: 'Assign', desc: 'The right engineer is auto-notified based on service ownership. No more Slack threads asking "who owns payments?"' },
  { num: '04', icon: '▲', title: 'Resolve', desc: 'Fix, document, and generate post-mortems from one screen. Every incident makes your team stronger.' },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" style={{ padding: '72px 20px', maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: 52 }}>
        <h2 style={{ fontSize: 40, fontWeight: 700, marginBottom: 14, lineHeight: 1.15 }}>
          From alert to root cause in 30 seconds
        </h2>
        <p style={{ fontSize: 18, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Four steps. One screen. Zero context switching.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 16,
      }}>
        {STEPS.map((step, i) => (
          <div key={step.num} className="wr-panel" style={{
            padding: '32px 22px',
            textAlign: 'center',
            position: 'relative',
          }}>
            <div style={{
              fontSize: 40,
              marginBottom: 18,
              filter: 'drop-shadow(0 0 12px rgba(99,102,241,0.4))',
            }}>
              {step.icon}
            </div>
            <div style={{
              fontSize: 12,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-indigo-light)',
              letterSpacing: 2,
              marginBottom: 10,
              fontWeight: 600,
            }}>
              STEP {step.num}
            </div>
            <h3 style={{ fontSize: 20, fontWeight: 700, marginBottom: 10 }}>{step.title}</h3>
            <p style={{ fontSize: 15, color: 'var(--text-muted)', lineHeight: 1.65, margin: 0 }}>{step.desc}</p>

            {/* Arrow between steps */}
            {i < STEPS.length - 1 && (
              <div style={{
                position: 'absolute',
                right: -14,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--accent-indigo)',
                fontSize: 20,
                zIndex: 2,
                opacity: 0.7,
              }}>
                →
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Demo video placeholder */}
      <div className="wr-panel" style={{
        marginTop: 48,
        padding: '72px 20px',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{
          fontSize: 56,
          marginBottom: 18,
          opacity: 0.4,
        }}>
          ▶
        </div>
        <div style={{ fontSize: 18, color: 'var(--text-secondary)', marginBottom: 10, fontWeight: 600 }}>
          Watch War Room in action
        </div>
        <div style={{ fontSize: 15, color: 'var(--text-muted)' }}>
          2 minute demo — from alert to resolution
        </div>
        {/* Animated progress bar */}
        <div style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 3,
          background: 'rgba(99,102,241,0.15)',
        }}>
          <div style={{
            width: '35%',
            height: '100%',
            background: 'var(--accent-indigo)',
            borderRadius: '0 2px 2px 0',
            boxShadow: '0 0 8px rgba(99,102,241,0.5)',
          }} />
        </div>
      </div>
    </section>
  );
}
