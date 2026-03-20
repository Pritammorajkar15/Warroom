'use client';

const TIERS = [
  {
    name: 'Starter',
    price: 'Free',
    period: '',
    desc: 'For small teams getting started',
    features: ['Up to 3 services', '5 incidents/month', 'AI root cause analysis', 'Service topology map', 'Email notifications'],
    cta: 'Get Started',
    highlighted: false,
  },
  {
    name: 'Team',
    price: '$29',
    period: '/mo',
    desc: 'For growing engineering teams',
    features: ['Unlimited services', 'Unlimited incidents', 'Jira integration', 'Auto-assignment', 'AI post-mortems', 'Stakeholder updates', 'Priority support'],
    cta: 'Start Free Trial',
    highlighted: true,
    note: 'Less than 2 users on PagerDuty',
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    desc: 'For large-scale operations',
    features: ['Everything in Team', 'SSO / SAML', 'Custom SLA', 'Dedicated support', 'On-prem deployment', 'Audit logs', 'Custom integrations'],
    cta: 'Contact Sales',
    highlighted: false,
  },
];

export default function Pricing() {
  return (
    <section id="pricing" style={{ padding: '72px 20px', maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: 52 }}>
        <h2 style={{ fontSize: 40, fontWeight: 700, marginBottom: 14, lineHeight: 1.15 }}>
          Simple, transparent pricing
        </h2>
        <p style={{ fontSize: 18, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Start free. Scale when you need to.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 20,
        alignItems: 'start',
      }}>
        {TIERS.map((t) => (
          <div
            key={t.name}
            className="wr-panel"
            style={{
              padding: '36px 28px',
              border: t.highlighted ? '1px solid var(--accent-indigo)' : '1px solid var(--border-default)',
              position: 'relative',
              ...(t.highlighted && { boxShadow: '0 8px 40px rgba(99,102,241,0.2), inset 0 1px 0 rgba(99,102,241,0.2)' }),
            }}
          >
            {t.highlighted && (
              <div style={{
                position: 'absolute',
                top: -12,
                left: '50%',
                transform: 'translateX(-50%)',
                fontSize: 11,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: 'var(--accent-indigo-light)',
                background: 'var(--bg-primary)',
                padding: '3px 12px',
                borderRadius: 4,
                border: '1px solid var(--accent-indigo)',
                letterSpacing: 1.5,
                fontWeight: 700,
                whiteSpace: 'nowrap',
              }}>
                MOST POPULAR
              </div>
            )}

            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>{t.name}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 3, marginBottom: 6 }}>
              <span style={{
                fontSize: 48,
                fontWeight: 800,
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                color: t.highlighted ? 'var(--accent-indigo-light)' : 'var(--text-primary)',
                lineHeight: 1,
              }}>
                {t.price}
              </span>
              {t.period && (
                <span style={{ fontSize: 16, color: 'var(--text-muted)' }}>{t.period}</span>
              )}
            </div>
            <div style={{ fontSize: 15, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.5 }}>{t.desc}</div>

            {t.note && (
              <div style={{
                fontSize: 13,
                color: 'var(--accent-green)',
                background: 'rgba(52,211,153,0.1)',
                padding: '8px 12px',
                borderRadius: 6,
                marginBottom: 20,
                border: '1px solid rgba(52,211,153,0.2)',
                fontWeight: 500,
              }}>
                {t.note}
              </div>
            )}

            <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 28px 0' }}>
              {t.features.map((f) => (
                <li key={f} style={{
                  fontSize: 15,
                  color: 'var(--text-secondary)',
                  padding: '7px 0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  borderBottom: '1px solid rgba(99,102,241,0.06)',
                }}>
                  <span style={{ color: 'var(--accent-green)', fontSize: 13, flexShrink: 0 }}>✓</span>
                  {f}
                </li>
              ))}
            </ul>

            <a
              href="/auth"
              className={`wr-btn ${t.highlighted ? 'wr-btn--primary' : ''}`}
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '13px',
                fontSize: 15,
                textDecoration: 'none',
                ...(!t.highlighted && {
                  background: 'transparent',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-secondary)',
                }),
              }}
            >
              {t.cta}
            </a>
          </div>
        ))}
      </div>
    </section>
  );
}
