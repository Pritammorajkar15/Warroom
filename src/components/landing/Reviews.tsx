'use client';

const REVIEWS = [
  {
    name: 'Arjun Mehta',
    role: 'Staff SRE at Razorpay',
    text: 'We went from 45-minute war rooms to 3-minute resolutions. The AI cascade analysis is scarily accurate — it found a Redis connection leak that 4 engineers missed during a live incident.',
    stars: 5,
  },
  {
    name: 'Sneha Deshmukh',
    role: 'Platform Lead at Zomato',
    text: 'The auto-assignment alone saved us. During peak dinner hours, knowing instantly who owns the failing service means we skip the 10-minute "who\'s on call" Slack thread.',
    stars: 5,
  },
  {
    name: 'Vikram Patel',
    role: 'VP Engineering at CRED',
    text: 'The stakeholder message feature is underrated. My CEO gets a plain English update while engineers get the technical breakdown. No more translating jargon at 2am.',
    stars: 5,
  },
  {
    name: 'Priya Sharma',
    role: 'SRE Manager at PhonePe',
    text: 'We integrated War Room with our payment gateway in 15 minutes. The /api/ingest endpoint is dead simple. First P0 after integration was resolved in under 2 minutes.',
    stars: 5,
  },
  {
    name: 'Karthik Iyer',
    role: 'DevOps Lead at Swiggy',
    text: 'The service topology visualization during an incident is a game-changer. Seeing the cascade chain in real-time instead of grepping through 6 different log dashboards? Chef\'s kiss.',
    stars: 4,
  },
  {
    name: 'Ananya Reddy',
    role: 'Backend Engineer at Meesho',
    text: 'Auto-generated post-mortems saved our team ~4 hours per week. The AI captures the timeline, root cause, and action items better than most humans writing them after the fact.',
    stars: 5,
  },
];

export default function Reviews() {
  return (
    <section id="reviews" style={{ padding: '72px 20px', maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: 52 }}>
        <h2 style={{ fontSize: 40, fontWeight: 700, marginBottom: 14, lineHeight: 1.15 }}>
          Loved by on-call engineers
        </h2>
        <p style={{ fontSize: 18, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Teams across India&apos;s top tech companies trust War Room for their incidents.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, 1fr)',
        gap: 20,
      }}>
        {REVIEWS.map((r) => (
          <div key={r.name} className="wr-panel" style={{ padding: '28px 24px' }}>
            <div style={{ display: 'flex', gap: 4, marginBottom: 14 }}>
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} style={{
                  color: i < r.stars ? 'var(--accent-amber)' : 'var(--text-dim)',
                  fontSize: 15,
                }}>
                  ★
                </span>
              ))}
            </div>
            <p style={{
              fontSize: 15,
              color: 'var(--text-secondary)',
              lineHeight: 1.7,
              margin: '0 0 20px 0',
            }}>
              &quot;{r.text}&quot;
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: 'rgba(99,102,241,0.18)',
                border: '1px solid rgba(99,102,241,0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 13,
                fontWeight: 700,
                color: 'var(--accent-indigo-light)',
                fontFamily: 'var(--font-jetbrains-mono), monospace',
                flexShrink: 0,
              }}>
                {r.name.split(' ').map((n) => n[0]).join('')}
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>{r.name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>{r.role}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
