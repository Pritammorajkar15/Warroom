import { NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase';
import { verifyState } from '@/lib/oauth-state';

const ATLASSIAN_CLIENT_ID = process.env.ATLASSIAN_CLIENT_ID;
const ATLASSIAN_CLIENT_SECRET = process.env.ATLASSIAN_CLIENT_SECRET;
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL
  || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  const redirectTo = `${BASE_URL}/dashboard/settings?tab=integrations`;

  if (error) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=${encodeURIComponent(error)}`);
  }

  if (!code || !state) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=missing_code_or_state`);
  }

  const parsed = verifyState(state);
  if (!parsed) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=invalid_state`);
  }

  if (!ATLASSIAN_CLIENT_ID || !ATLASSIAN_CLIENT_SECRET) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=server_not_configured`);
  }

  const redirectUri = `${BASE_URL}/api/integrations/oauth/jira/callback`;
  const tokenRes = await fetch('https://auth.atlassian.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: ATLASSIAN_CLIENT_ID,
      client_secret: ATLASSIAN_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri,
    }),
  });

  const tokenData = await tokenRes.json();
  if (tokenData.error) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=${encodeURIComponent(tokenData.error_description || tokenData.error)}`);
  }

  const accessToken = tokenData.access_token;

  const resourcesRes = await fetch('https://api.atlassian.com/oauth/token/accessible-resources', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const resources = await resourcesRes.json();
  if (!Array.isArray(resources) || resources.length === 0) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=no_jira_sites`);
  }

  const first = resources[0];
  const cloudId = first.id;
  const siteUrl = first.url || '';

  const supabase = createServiceClient();
  const { error: dbError } = await supabase
    .from('user_integrations')
    .upsert(
      {
        user_id: parsed.userId,
        jira_access_token: accessToken,
        jira_cloud_id: cloudId,
        jira_domain: siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''),
        jira_project_key: 'WAR',
        jira_connected_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

  if (dbError) {
    return Response.redirect(`${redirectTo}&jira_oauth_error=db_save_failed`);
  }

  return Response.redirect(`${redirectTo}&jira_oauth_success=1`);
}
