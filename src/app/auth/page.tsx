'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';

const FEATURES = [
  { icon: '◈', title: 'AI Root Cause Analysis', desc: 'Claude traces the cascade chain across all services in seconds' },
  { icon: '⚡', title: 'Real-time Service Map', desc: 'Live topology with health scores, latency, and dependency visualization' },
  { icon: '👥', title: 'Auto-Assignment', desc: 'Ownership-based routing ensures the right engineer gets paged instantly' },
  { icon: '▲', title: 'One-Click Resolution', desc: 'Fix, document, and generate post-mortems from a single screen' },
];

const ONBOARDING_STEPS = [
  { icon: '⚡', title: 'Detect', desc: 'War Room monitors your services 24/7 and catches anomalies before they become outages.' },
  { icon: '◈', title: 'Analyze', desc: 'AI traces the root cause chain across all services — no more jumping between dashboards.' },
  { icon: '👥', title: 'Assign', desc: 'The right engineer is auto-notified based on service ownership. No more "who owns this?"' },
  { icon: '▲', title: 'Resolve', desc: 'Fix, document, and generate post-mortems from one screen. Every incident makes your team stronger.' },
];

const TOTAL_ONBOARDING = 6; // 4 info + Slack + Jira

const ROLE_OPTIONS = [
  'CTO / VP Engineering',
  'Founder',
  'SRE Lead',
  'DevOps Engineer',
  'Backend Engineer',
  'Fullstack Engineer',
  'Platform Engineer',
  'Other',
];

type SignupStep = 'account-type' | 'profile' | 'credentials';

export default function AuthPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [signupStep, setSignupStep] = useState<SignupStep>('account-type');

  // Credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Profile fields
  const [accountType, setAccountType] = useState<'individual' | 'organization' | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');

  const [authCheckReady, setAuthCheckReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [savedToken, setSavedToken] = useState<string | null>(null);

  // Integration fields — Step 5 (Slack)
  const [slackWebhook, setSlackWebhook] = useState('');
  const [slackChannel, setSlackChannel] = useState('#incidents');
  const [slackGeneral, setSlackGeneral] = useState('#general');
  const [slackTesting, setSlackTesting] = useState(false);
  const [slackTestResult, setSlackTestResult] = useState<{ ok?: boolean; error?: string } | null>(null);

  // Integration fields — Step 6 (Jira)
  const [jiraDomain, setJiraDomain] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [jiraToken, setJiraToken] = useState('');
  const [jiraProject, setJiraProject] = useState('WAR');
  const [jiraShowToken, setJiraShowToken] = useState(false);
  const [jiraTesting, setJiraTesting] = useState(false);
  const [jiraTestResult, setJiraTestResult] = useState<{ ok?: boolean; ticketKey?: string; ticketUrl?: string; error?: string } | null>(null);

  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const timeout = setTimeout(() => {
      if (!cancelled) setAuthCheckReady(true);
    }, 3000);

    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        if (cancelled) return;
        if (session) {
          router.replace('/dashboard');
          return;
        }
        setAuthCheckReady(true);
      })
      .catch(() => {
        if (!cancelled) setAuthCheckReady(true);
      })
      .finally(() => {
        clearTimeout(timeout);
      });

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  const switchMode = (m: 'signin' | 'signup') => {
    setMode(m);
    setSignupStep('account-type');
    setAccountType(null);
    setError('');
    setFullName('');
    setPhone('');
    setCompanyName('');
    setRoleTitle('');
  };

  const handleProfileNext = () => {
    if (!fullName.trim()) { setError('Full name is required'); return; }
    if (accountType === 'organization' && !companyName.trim()) { setError('Company name is required'); return; }
    setError('');
    setSignupStep('credentials');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;

        if (data.user && !data.session) {
          setError('Check your email to confirm your account, then sign in.');
          setMode('signin');
          setSignupStep('account-type');
          return;
        }

        if (data.session?.access_token) {
          setSavedToken(data.session.access_token);
        }

        setShowOnboarding(true);
        // Create profile immediately so OAuth callbacks can save to user_integrations
        if (data.session?.access_token && accountType) {
          fetch('/api/profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
            body: JSON.stringify({
              account_type: accountType,
              full_name: fullName,
              phone: phone || null,
              company_name: companyName || null,
              role_title: roleTitle || null,
            }),
          }).catch(() => {});
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace('/dashboard');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const finishOnboarding = async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (savedToken) headers['Authorization'] = `Bearer ${savedToken}`;

    // Create profile
    if (savedToken && accountType) {
      try {
        await fetch('/api/profile', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            account_type: accountType,
            full_name: fullName,
            phone: phone || null,
            company_name: companyName || null,
            role_title: roleTitle || null,
          }),
        });
      } catch {
        // Non-fatal
      }
    }

    // Save integrations if any were provided
    if (savedToken && (slackWebhook || jiraDomain)) {
      const integrationData: Record<string, string> = {};
      if (slackWebhook) {
        integrationData.slack_webhook_url = slackWebhook;
        integrationData.slack_channel_incidents = slackChannel;
        integrationData.slack_channel_general = slackGeneral;
        integrationData.slack_connected_at = new Date().toISOString();
      }
      if (jiraDomain && jiraEmail && jiraToken) {
        integrationData.jira_domain = jiraDomain;
        integrationData.jira_email = jiraEmail;
        integrationData.jira_api_token = jiraToken;
        integrationData.jira_project_key = jiraProject;
        integrationData.jira_connected_at = new Date().toISOString();
      }
      try {
        await fetch('/api/integrations/save', {
          method: 'POST',
          headers,
          body: JSON.stringify(integrationData),
        });
      } catch {
        // Non-fatal
      }
    }

    router.push('/dashboard');
  };

  const testSlack = async () => {
    setSlackTesting(true);
    setSlackTestResult(null);
    try {
      const res = await fetch('/api/integrations/test-slack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slack_webhook_url: slackWebhook,
          slack_channel_incidents: slackChannel,
        }),
      });
      const data = await res.json();
      setSlackTestResult(data);
    } catch {
      setSlackTestResult({ error: 'Connection failed' });
    } finally {
      setSlackTesting(false);
    }
  };

  const testJira = async () => {
    setJiraTesting(true);
    setJiraTestResult(null);
    try {
      const res = await fetch('/api/integrations/test-jira', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jira_domain: jiraDomain,
          jira_email: jiraEmail,
          jira_api_token: jiraToken,
          jira_project_key: jiraProject,
        }),
      });
      const data = await res.json();
      setJiraTestResult(data);
    } catch {
      setJiraTestResult({ error: 'Connection failed' });
    } finally {
      setJiraTesting(false);
    }
  };

  // ── Onboarding carousel ────────────────────────
  if (showOnboarding) {
    // Progress dots
    const progressDots = (
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 32 }}>
        {Array.from({ length: TOTAL_ONBOARDING }).map((_, i) => (
          <div key={i} style={{
            width: i < 4 ? 28 : 20,
            height: 3,
            borderRadius: 2,
            background: i <= onboardingStep ? 'var(--accent-indigo)' : 'var(--border-default)',
            transition: 'background 0.3s ease',
          }} />
        ))}
      </div>
    );

    // Step 5: Slack
    if (onboardingStep === 4) {
      const connectSlackOAuth = async () => {
        const token = savedToken || (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) return;
        const res = await fetch('/api/integrations/oauth/slack/init', { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        if (data.redirectUrl) window.location.href = data.redirectUrl;
        else if (data.error) setError(data.error);
      };
      return (
        <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="wr-panel" style={{ maxWidth: 500, width: '100%', padding: '48px 40px' }}>
            {progressDots}
            <div style={{ fontSize: 36, marginBottom: 12, textAlign: 'center' }}>🔔</div>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', letterSpacing: 2, marginBottom: 8, textAlign: 'center' }}>
              STEP 5 OF 6
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6, textAlign: 'center' }}>Connect Slack</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 24, textAlign: 'center' }}>
              Get incident alerts posted to your Slack channels automatically.
            </p>

            <button className="wr-btn wr-btn--primary" onClick={connectSlackOAuth}
              style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: 14, marginBottom: 16 }}>
              Connect with Slack (OAuth)
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>or enter webhook manually</span>
              <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label="Webhook URL">
                <input className="wr-input" type="url" value={slackWebhook} onChange={e => setSlackWebhook(e.target.value)}
                  placeholder="https://hooks.slack.com/services/..." />
              </Field>
              <Field label="Incidents Channel">
                <input className="wr-input" type="text" value={slackChannel} onChange={e => setSlackChannel(e.target.value)}
                  placeholder="#incidents" />
              </Field>
              <Field label="General Channel">
                <input className="wr-input" type="text" value={slackGeneral} onChange={e => setSlackGeneral(e.target.value)}
                  placeholder="#general" />
              </Field>
            </div>

            {slackWebhook && (
              <div style={{ marginTop: 12 }}>
                <button className="wr-btn" onClick={testSlack} disabled={slackTesting}
                  style={{ fontSize: 12, padding: '7px 16px', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', background: 'transparent' }}>
                  {slackTesting ? 'Testing...' : 'Test Connection'}
                </button>
                {slackTestResult && (
                  <span style={{ marginLeft: 12, fontSize: 12, color: slackTestResult.ok ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                    {slackTestResult.ok ? `✓ Test message sent to ${slackChannel}` : `✗ ${slackTestResult.error}`}
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, marginTop: 28, alignItems: 'center' }}>
              <button className="wr-btn" onClick={() => setOnboardingStep(3)}
                style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '10px 20px', fontSize: 13 }}>
                ← Back
              </button>
              <button className="wr-btn wr-btn--primary" onClick={() => setOnboardingStep(5)}
                style={{ flex: 1, justifyContent: 'center', padding: '10px 28px', fontSize: 14 }}>
                {slackWebhook ? 'Save & Continue →' : 'Continue →'}
              </button>
            </div>
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button onClick={() => setOnboardingStep(5)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>
                Skip for now
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Step 6: Jira
    if (onboardingStep === 5) {
      const connectJiraOAuth = async () => {
        const token = savedToken || (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) return;
        const res = await fetch('/api/integrations/oauth/jira/init', { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        if (data.redirectUrl) window.location.href = data.redirectUrl;
        else if (data.error) setError(data.error);
      };
      return (
        <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="wr-panel" style={{ maxWidth: 500, width: '100%', padding: '48px 40px' }}>
            {progressDots}
            <div style={{ fontSize: 36, marginBottom: 12, textAlign: 'center' }}>🎫</div>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', letterSpacing: 2, marginBottom: 8, textAlign: 'center' }}>
              STEP 6 OF 6
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6, textAlign: 'center' }}>Connect Jira</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 24, textAlign: 'center' }}>
              Auto-create tickets when incidents are declared.
            </p>

            <button className="wr-btn wr-btn--primary" onClick={connectJiraOAuth}
              style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: 14, marginBottom: 16 }}>
              Connect with Jira (OAuth)
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>or enter API token manually</span>
              <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label="Jira Domain">
                <input className="wr-input" type="text" value={jiraDomain} onChange={e => setJiraDomain(e.target.value)}
                  placeholder="yourcompany.atlassian.net" />
              </Field>
              <Field label="Email">
                <input className="wr-input" type="email" value={jiraEmail} onChange={e => setJiraEmail(e.target.value)}
                  placeholder="you@company.com" />
              </Field>
              <Field label={
                <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>API Token</span>
                  <a href="https://id.atlassian.com/manage-profile/security/api-tokens" target="_blank" rel="noopener noreferrer"
                    style={{ fontSize: 11, color: 'var(--accent-indigo)', textDecoration: 'none' }}>
                    Where do I find this? →
                  </a>
                </span>
              }>
                <div style={{ position: 'relative' }}>
                  <input className="wr-input" type={jiraShowToken ? 'text' : 'password'} value={jiraToken}
                    onChange={e => setJiraToken(e.target.value)} placeholder="your-jira-api-token"
                    style={{ paddingRight: 60 }} />
                  <button type="button" onClick={() => setJiraShowToken(!jiraShowToken)}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
                    {jiraShowToken ? 'HIDE' : 'SHOW'}
                  </button>
                </div>
              </Field>
              <Field label="Project Key">
                <input className="wr-input" type="text" value={jiraProject} onChange={e => setJiraProject(e.target.value.toUpperCase())}
                  placeholder="WAR" />
              </Field>
            </div>

            {jiraDomain && jiraEmail && jiraToken && (
              <div style={{ marginTop: 12 }}>
                <button className="wr-btn" onClick={testJira} disabled={jiraTesting}
                  style={{ fontSize: 12, padding: '7px 16px', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', background: 'transparent' }}>
                  {jiraTesting ? 'Testing...' : 'Test Connection'}
                </button>
                {jiraTestResult && (
                  <span style={{ marginLeft: 12, fontSize: 12, color: jiraTestResult.ok ? 'var(--accent-green)' : 'var(--accent-red)' }}>
                    {jiraTestResult.ok
                      ? `✓ Connected — test ticket ${jiraTestResult.ticketKey} created`
                      : `✗ ${jiraTestResult.error}`}
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, marginTop: 28, alignItems: 'center' }}>
              <button className="wr-btn" onClick={() => setOnboardingStep(4)}
                style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '10px 20px', fontSize: 13 }}>
                ← Back
              </button>
              <button className="wr-btn wr-btn--primary" onClick={finishOnboarding}
                style={{ flex: 1, justifyContent: 'center', padding: '10px 28px', fontSize: 14 }}>
                {jiraDomain ? 'Save & Enter War Room →' : 'Enter War Room →'}
              </button>
            </div>
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button onClick={finishOnboarding}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>
                Skip for now
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Steps 0–3: Info carousel
    const step = ONBOARDING_STEPS[onboardingStep];
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
        <div className="wr-panel" style={{ maxWidth: 480, width: '100%', padding: '48px 40px', textAlign: 'center' }}>
          {progressDots}
          <div style={{ fontSize: 48, marginBottom: 20, filter: 'drop-shadow(0 0 12px rgba(99,102,241,0.4))' }}>{step.icon}</div>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', letterSpacing: 2, marginBottom: 8 }}>
            STEP {onboardingStep + 1} OF {TOTAL_ONBOARDING}
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)' }}>{step.title}</h2>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 36 }}>{step.desc}</p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            {onboardingStep > 0 && (
              <button className="wr-btn" onClick={() => setOnboardingStep(onboardingStep - 1)}
                style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '10px 24px', fontSize: 13 }}>
                Back
              </button>
            )}
            <button className="wr-btn wr-btn--primary"
              onClick={() => setOnboardingStep(onboardingStep + 1)}
              style={{ padding: '10px 28px', fontSize: 14 }}>
              Continue →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Loading (auth check) ───────────────────────
  if (!authCheckReady) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)' }}>
          ◈ Loading...
        </div>
      </div>
    );
  }

  // ── Sign In form ───────────────────────────────
  if (mode === 'signin') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 48px', maxWidth: 520 }}>
          <Logo />
          <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>Welcome back, Commander</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 32 }}>Sign in to access your incident command center.</p>
          {error && <ErrorBox message={error} />}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Field label="Email">
              <input className="wr-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="commander@company.com" required />
            </Field>
            <Field label="Password">
              <input className="wr-input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required minLength={6} />
            </Field>
            <button className="wr-btn wr-btn--primary" type="submit" disabled={loading}
              style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: 14, marginTop: 4 }}>
              {loading ? 'Signing in...' : 'Sign In →'}
            </button>
          </form>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 20 }}>
            Don&apos;t have an account?{' '}
            <button onClick={() => switchMode('signup')} style={{ background: 'none', border: 'none', color: 'var(--accent-indigo)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
              Sign Up
            </button>
          </p>
        </div>
      </div>
    );
  }

  // ── Sign Up — Step 1: Account Type ────────────
  if (signupStep === 'account-type') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 48px', maxWidth: 560 }}>
          <Logo />
          <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', letterSpacing: 2, marginBottom: 12 }}>
            STEP 1 OF 3
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 8 }}>How will you use War Room?</h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 32 }}>
            This helps us set up the right experience for you.
          </p>

          <div style={{ display: 'flex', gap: 12, marginBottom: 32 }}>
            {([
              {
                type: 'individual' as const,
                icon: '👤',
                label: 'Individual',
                desc: 'Just me — solo dev, SRE, or freelancer managing my own services',
              },
              {
                type: 'organization' as const,
                icon: '🏢',
                label: 'Organization',
                desc: 'My company, startup, or engineering team managing shared infrastructure',
              },
            ] as const).map(opt => {
              const active = accountType === opt.type;
              return (
                <button
                  key={opt.type}
                  onClick={() => setAccountType(opt.type)}
                  style={{
                    flex: 1,
                    padding: '20px 16px',
                    border: `2px solid ${active ? 'var(--accent-indigo)' : 'var(--border-default)'}`,
                    borderRadius: 6,
                    background: active ? 'rgba(99,102,241,0.08)' : 'rgba(4,5,15,0.4)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ fontSize: 28, marginBottom: 10 }}>{opt.icon}</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: active ? 'var(--text-primary)' : 'var(--text-secondary)', marginBottom: 6 }}>{opt.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{opt.desc}</div>
                </button>
              );
            })}
          </div>

          <button
            className="wr-btn wr-btn--primary"
            disabled={!accountType}
            onClick={() => { setError(''); setSignupStep('profile'); }}
            style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: 14 }}
          >
            Continue →
          </button>

          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 20 }}>
            Already have an account?{' '}
            <button onClick={() => switchMode('signin')} style={{ background: 'none', border: 'none', color: 'var(--accent-indigo)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
              Sign In
            </button>
          </p>
        </div>

        <RightPanel />
      </div>
    );
  }

  // ── Sign Up — Step 2: Profile Fields ──────────
  if (signupStep === 'profile') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 48px', maxWidth: 560 }}>
          <Logo />
          <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', letterSpacing: 2, marginBottom: 12 }}>
            STEP 2 OF 3
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 8 }}>
            {accountType === 'organization' ? 'Tell us about your company' : 'Tell us about yourself'}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 28 }}>
            {accountType === 'organization'
              ? 'Used to set up your organization workspace and invite teammates.'
              : 'Used to personalize your War Room experience.'}
          </p>

          {error && <ErrorBox message={error} />}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {accountType === 'organization' && (
              <Field label="Company Name *">
                <input className="wr-input" type="text" value={companyName} onChange={e => setCompanyName(e.target.value)}
                  placeholder="Acme Corp" required />
              </Field>
            )}
            <Field label="Your Full Name *">
              <input className="wr-input" type="text" value={fullName} onChange={e => setFullName(e.target.value)}
                placeholder="Arjun Mehta" required />
            </Field>
            <Field label={accountType === 'organization' ? 'Your Role *' : 'Role (optional)'}>
              <select
                className="wr-input"
                value={roleTitle}
                onChange={e => setRoleTitle(e.target.value)}
                style={{ cursor: 'pointer' }}
              >
                <option value="">Select your role</option>
                {ROLE_OPTIONS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Phone (optional)">
              <input className="wr-input" type="tel" value={phone} onChange={e => setPhone(e.target.value)}
                placeholder="+91 98765 43210" />
            </Field>
          </div>

          <div style={{ display: 'flex', gap: 12, marginTop: 28 }}>
            <button className="wr-btn" onClick={() => { setError(''); setSignupStep('account-type'); }}
              style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '11px 20px', fontSize: 13 }}>
              ← Back
            </button>
            <button className="wr-btn wr-btn--primary" onClick={handleProfileNext}
              style={{ flex: 1, justifyContent: 'center', padding: '12px', fontSize: 14 }}>
              Continue →
            </button>
          </div>

          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 20 }}>
            Already have an account?{' '}
            <button onClick={() => switchMode('signin')} style={{ background: 'none', border: 'none', color: 'var(--accent-indigo)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
              Sign In
            </button>
          </p>
        </div>

        <RightPanel />
      </div>
    );
  }

  // ── Sign Up — Step 3: Credentials ─────────────
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', display: 'flex' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 48px', maxWidth: 520 }}>
        <Logo />
        <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo)', letterSpacing: 2, marginBottom: 12 }}>
          STEP 3 OF 3
        </div>
        <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 8 }}>Create your login</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 32 }}>
          {accountType === 'organization'
            ? `Setting up War Room for ${companyName || 'your organization'}.`
            : `Setting up your personal War Room, ${fullName.split(' ')[0] || 'Commander'}.`}
        </p>

        {error && <ErrorBox message={error} />}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Field label="Work Email *">
            <input className="wr-input" type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="commander@company.com" required />
          </Field>
          <Field label="Password *">
            <input className="wr-input" type="password" value={password} onChange={e => setPassword(e.target.value)}
              placeholder="••••••••" required minLength={6} />
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>Minimum 6 characters</div>
          </Field>

          <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
            <button type="button" className="wr-btn" onClick={() => { setError(''); setSignupStep('profile'); }}
              style={{ background: 'transparent', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', padding: '11px 20px', fontSize: 13 }}>
              ← Back
            </button>
            <button className="wr-btn wr-btn--primary" type="submit" disabled={loading}
              style={{ flex: 1, justifyContent: 'center', padding: '12px', fontSize: 14 }}>
              {loading ? 'Creating account...' : 'Create Account →'}
            </button>
          </div>
        </form>

        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 20 }}>
          Already have an account?{' '}
          <button onClick={() => switchMode('signin')} style={{ background: 'none', border: 'none', color: 'var(--accent-indigo)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 }}>
            Sign In
          </button>
        </p>
      </div>

      <RightPanel />
    </div>
  );
}

// ── Shared sub-components ──────────────────────

function Logo() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 40 }}>
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-red)', filter: 'drop-shadow(0 0 6px var(--accent-red))' }} />
      <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: 1 }}>
        WARROOM<span style={{ color: 'var(--accent-indigo)' }}>.ai</span>
      </span>
    </div>
  );
}

function Field({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div className="wr-panel wr-panel--alert" style={{ padding: '10px 14px', marginBottom: 16, fontSize: 13, color: 'var(--accent-red)' }}>
      {message}
    </div>
  );
}

function RightPanel() {
  return (
    <div style={{ flex: 1, background: 'rgba(99,102,241,0.03)', borderLeft: '1px solid var(--border-default)', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 48px' }}>
      <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 32, color: 'var(--text-secondary)' }}>What you get with War Room</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {FEATURES.map(f => (
          <div key={f.title} style={{ display: 'flex', gap: 14 }}>
            <div style={{ width: 36, height: 36, borderRadius: 3, background: 'rgba(99,102,241,0.1)', border: '1px solid var(--border-default)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
              {f.icon}
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{f.title}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.4 }}>{f.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
