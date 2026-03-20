'use client';

import { useState } from 'react';

const FOOTER_LINKS = {
  Product: ['Features', 'Pricing', 'Integrations', 'Changelog', 'Roadmap'],
  Company: ['About', 'Blog', 'Careers', 'Press'],
  Resources: ['Documentation', 'API Reference', 'Status Page', 'Community'],
  Legal: ['Privacy Policy', 'Terms of Service', 'Security', 'DPA'],
};

export default function Footer() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <footer style={{ borderTop: '1px solid var(--border-default)', marginTop: 48 }}>
      {/* Email capture */}
      <section style={{
        padding: '60px 20px',
        maxWidth: 600,
        margin: '0 auto',
        textAlign: 'center',
      }}>
        <h3 style={{ fontSize: 28, fontWeight: 700, marginBottom: 10 }}>
          Join the waitlist
        </h3>
        <p style={{ fontSize: 16, color: 'var(--text-muted)', marginBottom: 24, lineHeight: 1.6 }}>
          Get early access to new features and priority support.
        </p>
        {submitted ? (
          <div style={{
            fontSize: 15,
            color: 'var(--accent-green)',
            padding: '14px 24px',
            background: 'rgba(52,211,153,0.1)',
            borderRadius: 8,
            border: '1px solid rgba(52,211,153,0.25)',
            fontWeight: 500,
          }}>
            ✓ You&apos;re on the list! We&apos;ll be in touch.
          </div>
        ) : (
          <form
            onSubmit={(e) => { e.preventDefault(); setSubmitted(true); }}
            style={{ display: 'flex', gap: 10 }}
          >
            <input
              className="wr-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              required
              style={{ flex: 1 }}
            />
            <button className="wr-btn wr-btn--primary" type="submit" style={{ padding: '11px 22px', fontSize: 15, whiteSpace: 'nowrap' }}>
              Join Waitlist
            </button>
          </form>
        )}
      </section>

      {/* Links */}
      <div style={{
        maxWidth: 1100,
        margin: '0 auto',
        padding: '48px 20px',
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 40,
        borderTop: '1px solid var(--border-default)',
      }}>
        {Object.entries(FOOTER_LINKS).map(([section, links]) => (
          <div key={section}>
            <div style={{
              fontSize: 13,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              fontWeight: 700,
              letterSpacing: 1.5,
              color: 'var(--text-secondary)',
              marginBottom: 18,
            }}>
              {section.toUpperCase()}
            </div>
            {links.map((link) => (
              <div key={link} style={{ marginBottom: 10 }}>
                <span style={{
                  fontSize: 15,
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  transition: 'color 0.2s ease',
                }}>
                  {link}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Bottom bar */}
      <div style={{
        maxWidth: 1100,
        margin: '0 auto',
        padding: '24px 20px',
        borderTop: '1px solid var(--border-default)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 14,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: 'var(--accent-red)',
              filter: 'drop-shadow(0 0 5px var(--accent-red))',
            }} />
            <span style={{ fontSize: 15, fontWeight: 700 }}>
              WARROOM<span style={{ color: 'var(--accent-indigo)' }}>.ai</span>
            </span>
          </div>
          <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>
            Built at AI-MAHAKURUKSHETRA 2026, Goa
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Compliance badges */}
          {['SOC2', 'GDPR'].map((badge) => (
            <span key={badge} style={{
              fontSize: 11,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--text-muted)',
              background: 'rgba(99,102,241,0.08)',
              padding: '4px 10px',
              borderRadius: 4,
              border: '1px solid var(--border-default)',
              letterSpacing: 1,
              fontWeight: 600,
            }}>
              {badge}
            </span>
          ))}
          <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>
            contact@warroom.ai
          </span>
        </div>
      </div>
    </footer>
  );
}
