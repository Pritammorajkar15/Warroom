import { NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase';
import { verifyState } from '@/lib/oauth-state';

const SLACK_CLIENT_ID = process.env.SLACK_CLIENT_ID;
const SLACK_CLIENT_SECRET = process.env.SLACK_CLIENT_SECRET;
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL
  || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const error = searchParams.get('error');

  const redirectTo = `${BASE_URL}/dashboard/settings?tab=integrations`;

  if (error) {
    return Response.redirect(`${redirectTo}&slack_oauth_error=${encodeURIComponent(error)}`);
  }

  if (!code || !state) {
    return Response.redirect(`${redirectTo}&slack_oauth_error=missing_code_or_state`);
  }

  const parsed = verifyState(state);
  if (!parsed) {
    return Response.redirect(`${redirectTo}&slack_oauth_error=invalid_state`);
  }

  if (!SLACK_CLIENT_ID || !SLACK_CLIENT_SECRET) {
    return Response.redirect(`${redirectTo}&slack_oauth_error=server_not_configured`);
  }

  const redirectUri = `${BASE_URL}/api/integrations/oauth/slack/callback`;
  const body = new URLSearchParams({
    client_id: SLACK_CLIENT_ID,
    client_secret: SLACK_CLIENT_SECRET,
    code,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

  const tokenRes = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const tokenData = await tokenRes.json();
  if (!tokenData.ok) {
    return Response.redirect(`${redirectTo}&slack_oauth_error=${encodeURIComponent(tokenData.error || 'token_exchange_failed')}`);
  }

  const botToken = tokenData.access_token;
  const teamId = tokenData.team?.id;
  const incomingWebhook = tokenData.incoming_webhook?.url;

  const supabase = createServiceClient();
  const { error: dbError } = await supabase
    .from('user_integrations')
    .upsert(
      {
        user_id: parsed.userId,
        slack_bot_token: botToken,
        slack_team_id: teamId,
        slack_webhook_url: incomingWebhook || null,
        slack_channel_incidents: tokenData.incoming_webhook?.channel ?? '#incidents',
        slack_connected_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

  if (dbError) {
    return Response.redirect(`${redirectTo}&slack_oauth_error=db_save_failed`);
  }

  return Response.redirect(`${redirectTo}&slack_oauth_success=1`);
}
