import { NextRequest } from 'next/server';
import { getUserFromRequest } from '@/lib/supabase';
import { createState } from '@/lib/oauth-state';

const SLACK_CLIENT_ID = process.env.SLACK_CLIENT_ID;
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL
  || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

export async function GET(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  if (!SLACK_CLIENT_ID) {
    return Response.json(
      { error: 'Slack OAuth not configured. Use manual webhook entry instead.' },
      { status: 503 }
    );
  }

  const state = createState(auth.userId);
  const redirectUri = `${BASE_URL}/api/integrations/oauth/slack/callback`;
  const scope = 'incoming-webhook,chat:write';
  const url = `https://slack.com/oauth/v2/authorize?client_id=${SLACK_CLIENT_ID}&scope=${encodeURIComponent(scope)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;

  return Response.json({ redirectUrl: url });
}
