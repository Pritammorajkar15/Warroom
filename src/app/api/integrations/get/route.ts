import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const supabase = createServiceClient();
  const { data } = await supabase
    .from('user_integrations')
    .select('*')
    .eq('user_id', auth.userId)
    .single();

  if (!data) {
    return Response.json({
      slack_connected: false,
      jira_connected: false,
      slack_channel_incidents: '#incidents',
      slack_channel_general: '#general',
      jira_project_key: 'WAR',
    });
  }

  // Mask sensitive fields
  return Response.json({
    ...data,
    slack_webhook_url: data.slack_webhook_url ? '••••••••' : null,
    jira_api_token: data.jira_api_token ? '••••••••' : null,
    slack_access_token: undefined,
    slack_bot_token: undefined,
    jira_access_token: undefined,
    // Computed connected status (OAuth or manual)
    slack_connected: !!((data.slack_webhook_url || data.slack_bot_token) && data.slack_connected_at),
    jira_connected: !!((data.jira_access_token && data.jira_cloud_id) || (data.jira_domain && data.jira_email && data.jira_api_token)) && !!data.jira_connected_at,
  });
}
