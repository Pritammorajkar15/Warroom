'use client';

import { useState, useEffect } from 'react';

const DEMO_STATES = [
  { label: 'DETECTING', color: 'var(--accent-red)', text: '[CRITICAL] payments: Circuit breaker OPEN — 47 failures/min' },
  { label: 'ANALYZING', color: 'var(--accent-amber)', text: '◈ Root cause: Stripe API timeout → cascade failure across 6 services' },
  { label: 'ASSIGNING', color: 'var(--accent-indigo)', text: '→ Kavita Kanwar (payments) + Rohan Shah (db, cache) auto-assigned' },
  { label: 'RESOLVED', color: 'var(--accent-green)', text: '✓ INCIDENT RESOLVED — Duration: 2m 18s — All services restored' },
];

export default function Hero() {
  const [demoIdx, setDemoIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setDemoIdx((prev) => (prev + 1) % DEMO_STATES.length);
    }, 2200);
    return () => clearInterval(timer);
  }, []);

  const demo = DEMO_STATES[demoIdx];

  return (
    <section style={{
      padding: '110px 20px 72px',
      maxWidth: 1100,
      margin: '0 auto',
      textAlign: 'center',
    }}>
      <h1 style={{
        fontSize: 64,
        fontWeight: 800,
        lineHeight: 1.08,
        marginBottom: 24,
        background: 'linear-gradient(135deg, #ffffff 0%, #c8d4f0 45%, #818cf8 100%)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        letterSpacing: -0.5,
      }}>
        Your AI Commander for<br />Production Incidents
      </h1>

      <p style={{
        fontSize: 19,
        color: 'var(--text-secondary)',
        lineHeight: 1.7,
        maxWidth: 640,
        margin: '0 auto 40px',
        fontWeight: 400,
      }}>
        When production breaks, engineers jump across 4–5 tools just to understand what happened.
        War Room pulls everything into one screen and tells you what broke, why, and who should fix it — in under 30 seconds.
      </p>

      {/* Demo window */}
      <div className="wr-panel" style={{
        maxWidth: 700,
        margin: '0 auto 36px',
        overflow: 'hidden',
      }}>
        {/* Title bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          padding: '10px 16px',
          borderBottom: '1px solid var(--border-default)',
          background: 'rgba(4,5,15,0.4)',
        }}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#f87171' }} />
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#fbbf24' }} />
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#34d399' }} />
          <span style={{
            fontSize: 12,
            fontFamily: 'var(--font-jetbrains-mono), monospace',
            color: 'var(--text-muted)',
            marginLeft: 10,
          }}>
            warroom.ai/dashboard
          </span>
        </div>
        {/* Demo content */}
        <div style={{ padding: '24px 28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <span style={{
              fontSize: 11,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: demo.color,
              background: `${demo.color}20`,
              padding: '4px 10px',
              borderRadius: 4,
              fontWeight: 700,
              letterSpacing: 1.2,
              border: `1px solid ${demo.color}40`,
              transition: 'all 0.3s ease',
            }}>
              {demo.label}
            </span>
            <div style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: demo.color,
              transition: 'background 0.3s ease',
            }} className="wr-dot-pulse" />
          </div>
          <div style={{
            fontSize: 14,
            fontFamily: 'var(--font-jetbrains-mono), monospace',
            color: 'var(--text-secondary)',
            textAlign: 'left',
            transition: 'all 0.3s ease',
            minHeight: 22,
            lineHeight: 1.6,
          }}>
            {demo.text}
          </div>
        </div>
      </div>

      {/* CTAs */}
      <div style={{ display: 'flex', gap: 14, justifyContent: 'center', marginBottom: 36 }}>
        <a href="/auth" className="wr-btn wr-btn--primary" style={{
          padding: '14px 32px',
          fontSize: 16,
          textDecoration: 'none',
        }}>
          → Start Free Trial
        </a>
        <button className="wr-btn" style={{
          padding: '14px 32px',
          fontSize: 16,
          background: 'transparent',
          border: '1px solid var(--border-default)',
          color: 'var(--text-secondary)',
        }}>
          ▶ Watch Demo
        </button>
      </div>

      {/* Trust line */}
      <div style={{
        fontSize: 14,
        color: 'var(--text-dim)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        flexWrap: 'wrap',
      }}>
        <span>Trusted by engineers at</span>
        {['Razorpay', 'Zomato', 'CRED', 'PhonePe', 'Swiggy'].map((name) => (
          <span key={name} style={{
            color: 'var(--text-muted)',
            fontWeight: 600,
          }}>
            {name}
          </span>
        ))}
      </div>
    </section>
  );
}
