'use client';

import Hero from '@/components/landing/Hero';
import Features from '@/components/landing/Features';
import HowItWorks from '@/components/landing/HowItWorks';
import Reviews from '@/components/landing/Reviews';
import Pricing from '@/components/landing/Pricing';
import Footer from '@/components/landing/Footer';

export default function LandingPage() {
  return (
    <div style={{ background: 'var(--bg-primary)', minHeight: '100vh' }}>
      {/* Announcement bar */}
      <div style={{
        background: 'rgba(99,102,241,0.1)',
        borderBottom: '1px solid var(--border-default)',
        padding: '9px 20px',
        textAlign: 'center',
        fontSize: 13,
        color: 'var(--text-secondary)',
        fontWeight: 500,
      }}>
        🚀 Built at AI-MAHAKURUKSHETRA 2026 · #1 on Product Hunt today
      </div>

      {/* Header */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        background: 'rgba(4,5,15,0.9)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border-default)',
      }}>
        <div style={{
          maxWidth: 1100,
          margin: '0 auto',
          padding: '0 20px',
          height: 56,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <div style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: 'var(--accent-red)',
              filter: 'drop-shadow(0 0 7px var(--accent-red))',
            }} />
            <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: 1 }}>
              WARROOM<span style={{ color: 'var(--accent-indigo)' }}>.ai</span>
            </span>
          </div>

          {/* Nav */}
          <nav style={{ display: 'flex', alignItems: 'center', gap: 32 }}>
            {[
              { label: 'Features', href: '#features' },
              { label: 'How it works', href: '#how-it-works' },
              { label: 'Reviews', href: '#reviews' },
              { label: 'Pricing', href: '#pricing' },
            ].map((link) => (
              <a
                key={link.label}
                href={link.href}
                style={{
                  fontSize: 15,
                  color: 'var(--text-muted)',
                  textDecoration: 'none',
                  transition: 'color 0.2s ease',
                  fontWeight: 500,
                }}
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Auth buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <a
              href="/auth"
              style={{
                fontSize: 15,
                color: 'var(--text-secondary)',
                textDecoration: 'none',
                fontWeight: 500,
              }}
            >
              Sign In
            </a>
            <a
              href="/auth"
              className="wr-btn wr-btn--primary"
              style={{
                padding: '8px 20px',
                fontSize: 14,
                textDecoration: 'none',
              }}
            >
              Get Started
            </a>
          </div>
        </div>
      </header>

      {/* Sections */}
      <Hero />
      <Features />
      <HowItWorks />
      <Reviews />
      <Pricing />
      <Footer />
    </div>
  );
}
