import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

// Fields that are reserved for OAuth flow — never overwrite from this route
const OAUTH_FIELDS = [
  'slack_access_token',
  'slack_team_id',
  'slack_bot_token',
  'jira_access_token',
  'jira_cloud_id',
];

export async function POST(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();

  // Strip OAuth fields — those are set only by OAuth flow
  for (const field of OAUTH_FIELDS) delete body[field];

  // Strip system fields
  delete body.id;
  delete body.user_id;
  delete body.org_id;
  delete body.created_at;
  delete body.updated_at;

  const supabase = createServiceClient();

  // Build the record — only include fields that were actually provided
  const record: Record<string, unknown> = {
    user_id: auth.userId,
    ...(auth.orgId ? { org_id: auth.orgId } : {}),
  };

  const allowedFields = [
    'slack_webhook_url',
    'slack_channel_incidents',
    'slack_channel_general',
    'slack_connected_at',
    'jira_domain',
    'jira_email',
    'jira_api_token',
    'jira_project_key',
    'jira_connected_at',
  ];

  for (const field of allowedFields) {
    if (field in body) record[field] = body[field];
  }

  const { error } = await supabase
    .from('user_integrations')
    .upsert(record, { onConflict: 'user_id' });

  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
