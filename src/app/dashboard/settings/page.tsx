'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';

interface Integration {
  slack_connected: boolean;
  jira_connected: boolean;
  slack_webhook_url: string | null;
  slack_channel_incidents: string;
  slack_channel_general: string;
  jira_domain: string | null;
  jira_email: string | null;
  jira_api_token: string | null;
  jira_project_key: string;
}

export default function SettingsPage() {
  const router = useRouter();
  const tokenRef = useRef<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [integration, setIntegration] = useState<Integration | null>(null);

  // Slack form state
  const [slackWebhook, setSlackWebhook] = useState('');
  const [slackChannel, setSlackChannel] = useState('#incidents');
  const [slackGeneral, setSlackGeneral] = useState('#general');
  const [slackTesting, setSlackTesting] = useState(false);
  const [slackSaving, setSlackSaving] = useState(false);
  const [slackTestMsg, setSlackTestMsg] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [slackSaveMsg, setSlackSaveMsg] = useState<string | null>(null);
  const [slackShowWebhook, setSlackShowWebhook] = useState(false);

  // Jira form state
  const [jiraDomain, setJiraDomain] = useState('');
  const [jiraEmail, setJiraEmail] = useState('');
  const [jiraToken, setJiraToken] = useState('');
  const [jiraProject, setJiraProject] = useState('WAR');
  const [jiraShowToken, setJiraShowToken] = useState(false);
  const [jiraTesting, setJiraTesting] = useState(false);
  const [jiraSaving, setJiraSaving] = useState(false);
  const [jiraTestMsg, setJiraTestMsg] = useState<{ ok?: boolean; ticketKey?: string; ticketUrl?: string; error?: string } | null>(null);
  const [jiraSaveMsg, setJiraSaveMsg] = useState<string | null>(null);

  // Get auth token
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.access_token) tokenRef.current = session.access_token;
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      tokenRef.current = session?.access_token ?? null;
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadIntegrations = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const res = await fetch('/api/integrations/get', {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (!res.ok) { setLoading(false); return; }
    const data: Integration = await res.json();
    setIntegration(data);
    setSlackChannel(data.slack_channel_incidents ?? '#incidents');
    setSlackGeneral(data.slack_channel_general ?? '#general');
    setJiraDomain(data.jira_domain ?? '');
    setJiraEmail(data.jira_email ?? '');
    setJiraProject(data.jira_project_key ?? 'WAR');
  };

  // Show OAuth callback result and reload
  useEffect(() => {
    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    const slackOk = params.get('slack_oauth_success');
    const slackErr = params.get('slack_oauth_error');
    const jiraOk = params.get('jira_oauth_success');
    const jiraErr = params.get('jira_oauth_error');
    if (slackOk) setSlackSaveMsg('✓ Slack connected via OAuth');
    if (slackErr) setSlackSaveMsg(`✗ Slack OAuth: ${slackErr}`);
    if (jiraOk) setJiraSaveMsg('✓ Jira connected via OAuth');
    if (jiraErr) setJiraSaveMsg(`✗ Jira OAuth: ${jiraErr}`);
    if (slackOk || slackErr || jiraOk || jiraErr) {
      window.history.replaceState({}, '', window.location.pathname);
      loadIntegrations();
    }
  }, []);

  // Load current integrations
  useEffect(() => {
    const run = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }
      await loadIntegrations();
      setLoading(false);
    };
    run();
  }, []);

  const authHeaders = (): Record<string, string> => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tokenRef.current) h['Authorization'] = `Bearer ${tokenRef.current}`;
    return h;
  };

  // ── Slack actions ──
  const testSlack = async () => {
    setSlackTesting(true);
    setSlackTestMsg(null);
    const res = await fetch('/api/integrations/test-slack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slack_webhook_url: slackWebhook || undefined,
        slack_channel_incidents: slackChannel,
      }),
    });
    setSlackTestMsg(await res.json());
    setSlackTesting(false);
  };

  const saveSlack = async () => {
    setSlackSaving(true);
    setSlackSaveMsg(null);
    const body: Record<string, string> = {
      slack_channel_incidents: slackChannel,
      slack_channel_general: slackGeneral,
    };
    if (slackWebhook) {
      body.slack_webhook_url = slackWebhook;
      body.slack_connected_at = new Date().toISOString();
    }
    const res = await fetch('/api/integrations/save', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setSlackSaveMsg(data.ok ? '✓ Slack settings saved' : `✗ ${data.error}`);
    if (data.ok) {
      setIntegration(prev => prev ? { ...prev, slack_connected: !!slackWebhook, slack_channel_incidents: slackChannel, slack_channel_general: slackGeneral } : prev);
    }
    setSlackSaving(false);
  };

  const disconnectSlack = async () => {
    setSlackSaving(true);
    await fetch('/api/integrations/save', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ slack_webhook_url: null, slack_connected_at: null }),
    });
    setSlackWebhook('');
    setIntegration(prev => prev ? { ...prev, slack_connected: false, slack_webhook_url: null } : prev);
    setSlackSaveMsg('Slack disconnected');
    setSlackSaving(false);
  };

  // ── Jira actions ──
  const testJira = async () => {
    setJiraTesting(true);
    setJiraTestMsg(null);
    const res = await fetch('/api/integrations/test-jira', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jira_domain: jiraDomain || undefined,
        jira_email: jiraEmail || undefined,
        jira_api_token: jiraToken || undefined,
        jira_project_key: jiraProject,
      }),
    });
    setJiraTestMsg(await res.json());
    setJiraTesting(false);
  };

  const saveJira = async () => {
    setJiraSaving(true);
    setJiraSaveMsg(null);
    const body: Record<string, string> = {
      jira_domain: jiraDomain,
      jira_email: jiraEmail,
      jira_project_key: jiraProject,
    };
    if (jiraToken) {
      body.jira_api_token = jiraToken;
      body.jira_connected_at = new Date().toISOString();
    }
    const res = await fetch('/api/integrations/save', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setJiraSaveMsg(data.ok ? '✓ Jira settings saved' : `✗ ${data.error}`);
    if (data.ok) {
      setIntegration(prev => prev ? { ...prev, jira_connected: !!(jiraDomain && jiraEmail && jiraToken), jira_domain: jiraDomain, jira_email: jiraEmail } : prev);
    }
    setJiraSaving(false);
  };

  const disconnectJira = async () => {
    setJiraSaving(true);
    await fetch('/api/integrations/save', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ jira_domain: null, jira_email: null, jira_api_token: null, jira_connected_at: null }),
    });
    setJiraDomain('');
    setJiraEmail('');
    setJiraToken('');
    setIntegration(prev => prev ? { ...prev, jira_connected: false, jira_domain: null, jira_email: null, jira_api_token: null } : prev);
    setJiraSaveMsg('Jira disconnected');
    setJiraSaving(false);
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)' }}>
          ◈ Loading settings...
        </span>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '32px 24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <button
          onClick={() => router.back()}
          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 18, cursor: 'pointer', padding: 0, lineHeight: 1 }}
        >
          ←
        </button>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Settings</h1>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0, marginTop: 2 }}>
            API credentials, Slack and Jira integrations.
          </p>
        </div>
      </div>

      {/* ── API Credentials ── */}
      <div className="wr-panel" style={{ padding: '24px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span style={{ fontSize: 20 }}>🔌</span>
          <span style={{ fontSize: 16, fontWeight: 700 }}>Ingest API</span>
          <span style={{ fontSize: 10, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-green)', background: 'rgba(52,211,153,0.1)', padding: '2px 8px', borderRadius: 2, border: '1px solid rgba(52,211,153,0.2)' }}>ACTIVE</span>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.5 }}>
          Send events from your app to WarRoom. WarRoom will auto-create incidents for <code style={{ color: 'var(--accent-red)', background: 'rgba(248,113,113,0.08)', padding: '1px 5px', borderRadius: 2 }}>CRITICAL</code> and <code style={{ color: 'var(--accent-amber)', background: 'rgba(251,191,36,0.08)', padding: '1px 5px', borderRadius: 2 }}>ERROR</code> events.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
          {/* Endpoint + secret */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', marginBottom: 5, letterSpacing: 0.5 }}>ENDPOINT</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <code style={{ fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-indigo-light)', background: 'rgba(4,5,15,0.6)', border: '1px solid var(--border-default)', padding: '8px 12px', borderRadius: 3, flex: 1 }}>
                  POST {typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com'}/api/ingest
                </code>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', marginBottom: 5, letterSpacing: 0.5 }}>SECRET KEY HEADER</div>
              <code style={{ fontSize: 12, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--accent-amber)', background: 'rgba(4,5,15,0.6)', border: '1px solid var(--border-default)', padding: '8px 12px', borderRadius: 3, display: 'block' }}>
                x-warroom-secret: {'<WARROOM_INGEST_SECRET from .env.local>'}
              </code>
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 5 }}>
                Set <code style={{ color: 'var(--accent-indigo-light)' }}>WARROOM_INGEST_SECRET</code> in your <code style={{ color: 'var(--accent-indigo-light)' }}>.env.local</code>. Leave blank to disable auth on the endpoint.
              </div>
            </div>
          </div>

          {/* Code snippet */}
          <div>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', marginBottom: 5, letterSpacing: 0.5 }}>EXAMPLE REQUEST</div>
            <pre style={{
              fontSize: 11,
              fontFamily: 'var(--font-jetbrains-mono), monospace',
              color: 'var(--accent-indigo-light)',
              background: 'rgba(4,5,15,0.7)',
              border: '1px solid var(--border-default)',
              padding: '12px 14px',
              borderRadius: 3,
              margin: 0,
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
            }}>{`fetch("https://your-domain.com/api/ingest", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-warroom-secret": process.env.WARROOM_INGEST_SECRET
  },
  body: JSON.stringify({
    service: "payments",     // your service name
    level: "CRITICAL",       // CRITICAL | ERROR | WARN | INFO
    message: "Stripe timeout 30s",
    metadata: { traceId: "abc123" }  // optional
  })
})`}</pre>
          </div>
        </div>

        {/* Levels table */}
        <div style={{ marginTop: 16, borderTop: '1px solid var(--border-default)', paddingTop: 14 }}>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace', color: 'var(--text-muted)', marginBottom: 10, letterSpacing: 0.5 }}>WHAT HAPPENS BY LEVEL</div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[
              { level: 'CRITICAL', color: 'var(--accent-red)', bg: 'rgba(248,113,113,0.08)', action: '→ Auto-creates P0 incident + notifies Slack' },
              { level: 'ERROR', color: 'var(--accent-amber)', bg: 'rgba(251,191,36,0.08)', action: '→ Auto-creates P1 incident' },
              { level: 'WARN', color: 'var(--accent-indigo-light)', bg: 'rgba(99,102,241,0.08)', action: '→ Logged, no incident created' },
              { level: 'INFO', color: 'var(--text-muted)', bg: 'rgba(4,5,15,0.4)', action: '→ Logged only' },
            ].map(r => (
              <div key={r.level} style={{ display: 'flex', alignItems: 'center', gap: 8, background: r.bg, border: `1px solid ${r.color}30`, borderRadius: 3, padding: '5px 10px', fontSize: 11, fontFamily: 'var(--font-jetbrains-mono), monospace' }}>
                <span style={{ color: r.color, fontWeight: 600 }}>{r.level}</span>
                <span style={{ color: 'var(--text-muted)' }}>{r.action}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>

        {/* ── Slack Card ── */}
        <div className="wr-panel" style={{ padding: '28px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22 }}>🔔</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>Slack</span>
            </div>
            <ConnectedBadge connected={integration?.slack_connected ?? false} />
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.5 }}>
            Post incident alerts and resolutions to your Slack channels.
          </p>

          <button className="wr-btn wr-btn--primary" onClick={async () => {
            const res = await fetch('/api/integrations/oauth/slack/init', { headers: authHeaders() });
            const data = await res.json();
            if (data.redirectUrl) window.location.href = data.redirectUrl;
            else if (data.error) setSlackSaveMsg(data.error);
          }} style={{ width: '100%', justifyContent: 'center', padding: '10px', fontSize: 13, marginBottom: 14 }}>
            Connect with Slack (OAuth)
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>or enter webhook manually</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <SettingField label="Webhook URL">
              <div style={{ position: 'relative' }}>
                <input className="wr-input" type={slackShowWebhook ? 'text' : 'password'}
                  value={slackWebhook}
                  onChange={e => setSlackWebhook(e.target.value)}
                  placeholder={integration?.slack_webhook_url ? '••••••••' : 'https://hooks.slack.com/services/...'}
                  style={{ paddingRight: 60 }}
                />
                <button type="button" onClick={() => setSlackShowWebhook(!slackShowWebhook)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
                  {slackShowWebhook ? 'HIDE' : 'SHOW'}
                </button>
              </div>
            </SettingField>

            <SettingField label="Incidents Channel">
              <input className="wr-input" type="text" value={slackChannel}
                onChange={e => setSlackChannel(e.target.value)} placeholder="#incidents" />
            </SettingField>

            <SettingField label="General Channel">
              <input className="wr-input" type="text" value={slackGeneral}
                onChange={e => setSlackGeneral(e.target.value)} placeholder="#general" />
            </SettingField>
          </div>

          {/* Test result */}
          {slackTestMsg && (
            <div style={{ marginTop: 12, fontSize: 12, color: slackTestMsg.ok ? 'var(--accent-green)' : 'var(--accent-red)' }}>
              {slackTestMsg.ok ? `✓ Test message sent to ${slackChannel}` : `✗ ${slackTestMsg.error}`}
            </div>
          )}
          {slackSaveMsg && (
            <div style={{ marginTop: 6, fontSize: 12, color: slackSaveMsg.startsWith('✓') ? 'var(--accent-green)' : 'var(--accent-red)' }}>
              {slackSaveMsg}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
            <button className="wr-btn" onClick={testSlack} disabled={slackTesting}
              style={{ fontSize: 12, padding: '7px 14px', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', background: 'transparent' }}>
              {slackTesting ? 'Testing...' : 'Test'}
            </button>
            <button className="wr-btn wr-btn--primary" onClick={saveSlack} disabled={slackSaving}
              style={{ fontSize: 12, padding: '7px 14px' }}>
              {slackSaving ? 'Saving...' : 'Save'}
            </button>
            {integration?.slack_connected && (
              <button className="wr-btn" onClick={disconnectSlack} disabled={slackSaving}
                style={{ fontSize: 12, padding: '7px 14px', border: '1px solid var(--accent-red)', color: 'var(--accent-red)', background: 'transparent', marginLeft: 'auto' }}>
                Disconnect
              </button>
            )}
          </div>
        </div>

        {/* ── Jira Card ── */}
        <div className="wr-panel" style={{ padding: '28px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22 }}>🎫</span>
              <span style={{ fontSize: 16, fontWeight: 700 }}>Jira</span>
            </div>
            <ConnectedBadge connected={integration?.jira_connected ?? false} />
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.5 }}>
            Auto-create tickets in your Jira project when incidents are declared.
          </p>

          <button className="wr-btn wr-btn--primary" onClick={async () => {
            const res = await fetch('/api/integrations/oauth/jira/init', { headers: authHeaders() });
            const data = await res.json();
            if (data.redirectUrl) window.location.href = data.redirectUrl;
            else if (data.error) setJiraSaveMsg(data.error);
          }} style={{ width: '100%', justifyContent: 'center', padding: '10px', fontSize: 13, marginBottom: 14 }}>
            Connect with Jira (OAuth)
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>or enter API token manually</span>
            <div style={{ flex: 1, height: 1, background: 'var(--border-default)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <SettingField label="Jira Domain">
              <input className="wr-input" type="text" value={jiraDomain}
                onChange={e => setJiraDomain(e.target.value)}
                placeholder={integration?.jira_domain ?? 'yourcompany.atlassian.net'} />
            </SettingField>

            <SettingField label="Email">
              <input className="wr-input" type="email" value={jiraEmail}
                onChange={e => setJiraEmail(e.target.value)}
                placeholder={integration?.jira_email ?? 'you@company.com'} />
            </SettingField>

            <SettingField label={
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>API Token</span>
                <a href="https://id.atlassian.com/manage-profile/security/api-tokens" target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: 11, color: 'var(--accent-indigo)', textDecoration: 'none' }}>
                  Get token →
                </a>
              </span>
            }>
              <div style={{ position: 'relative' }}>
                <input className="wr-input" type={jiraShowToken ? 'text' : 'password'}
                  value={jiraToken}
                  onChange={e => setJiraToken(e.target.value)}
                  placeholder={integration?.jira_api_token ? '••••••••' : 'your-jira-api-token'}
                  style={{ paddingRight: 60 }}
                />
                <button type="button" onClick={() => setJiraShowToken(!jiraShowToken)}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit' }}>
                  {jiraShowToken ? 'HIDE' : 'SHOW'}
                </button>
              </div>
            </SettingField>

            <SettingField label="Project Key">
              <input className="wr-input" type="text" value={jiraProject}
                onChange={e => setJiraProject(e.target.value.toUpperCase())} placeholder="WAR" />
            </SettingField>
          </div>

          {/* Test result */}
          {jiraTestMsg && (
            <div style={{ marginTop: 12, fontSize: 12, color: jiraTestMsg.ok ? 'var(--accent-green)' : 'var(--accent-red)' }}>
              {jiraTestMsg.ok
                ? <span>✓ Connected — test ticket <a href={jiraTestMsg.ticketUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-green)' }}>{jiraTestMsg.ticketKey}</a> created</span>
                : `✗ ${jiraTestMsg.error}`}
            </div>
          )}
          {jiraSaveMsg && (
            <div style={{ marginTop: 6, fontSize: 12, color: jiraSaveMsg.startsWith('✓') ? 'var(--accent-green)' : 'var(--accent-red)' }}>
              {jiraSaveMsg}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
            <button className="wr-btn" onClick={testJira} disabled={jiraTesting}
              style={{ fontSize: 12, padding: '7px 14px', border: '1px solid var(--border-default)', color: 'var(--text-secondary)', background: 'transparent' }}>
              {jiraTesting ? 'Testing...' : 'Test'}
            </button>
            <button className="wr-btn wr-btn--primary" onClick={saveJira} disabled={jiraSaving}
              style={{ fontSize: 12, padding: '7px 14px' }}>
              {jiraSaving ? 'Saving...' : 'Save'}
            </button>
            {integration?.jira_connected && (
              <button className="wr-btn" onClick={disconnectJira} disabled={jiraSaving}
                style={{ fontSize: 12, padding: '7px 14px', border: '1px solid var(--accent-red)', color: 'var(--accent-red)', background: 'transparent', marginLeft: 'auto' }}>
                Disconnect
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

function ConnectedBadge({ connected }: { connected: boolean }) {
  return (
    <span style={{
      fontSize: 11,
      fontFamily: 'var(--font-jetbrains-mono), monospace',
      color: connected ? 'var(--accent-green)' : 'var(--text-muted)',
      display: 'flex',
      alignItems: 'center',
      gap: 5,
    }}>
      <span style={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        background: connected ? 'var(--accent-green)' : 'var(--text-dim)',
        display: 'inline-block',
        boxShadow: connected ? '0 0 6px var(--accent-green)' : 'none',
      }} />
      {connected ? 'Connected' : 'Not connected'}
    </span>
  );
}

function SettingField({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 5 }}>{label}</label>
      {children}
    </div>
  );
}
