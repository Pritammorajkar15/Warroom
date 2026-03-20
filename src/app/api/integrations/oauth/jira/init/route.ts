import { NextRequest } from 'next/server';
import { getUserFromRequest } from '@/lib/supabase';
import { createState } from '@/lib/oauth-state';

const ATLASSIAN_CLIENT_ID = process.env.ATLASSIAN_CLIENT_ID;
const BASE_URL = process.env.NEXT_PUBLIC_APP_URL
  || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

const JIRA_SCOPES = 'read:jira-work write:jira-work';

export async function GET(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  if (!ATLASSIAN_CLIENT_ID) {
    return Response.json(
      { error: 'Jira OAuth not configured. Use manual API token entry instead.' },
      { status: 503 }
    );
  }

  const state = createState(auth.userId);
  const redirectUri = `${BASE_URL}/api/integrations/oauth/jira/callback`;
  const url = `https://auth.atlassian.com/authorize?client_id=${ATLASSIAN_CLIENT_ID}&scope=${encodeURIComponent(JIRA_SCOPES)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&response_type=code&prompt=consent`;

  return Response.json({ redirectUrl: url });
}
