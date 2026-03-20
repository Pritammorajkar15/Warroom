import { NextRequest } from 'next/server';
import { createJiraTicket, JiraCredentials } from '@/lib/jira';
import { createServiceClient } from '@/lib/supabase';

// Load user's Jira credentials from user_integrations, fallback to env vars
async function getJiraCreds(userId?: string | null): Promise<JiraCredentials> {
  if (userId) {
    const supabase = createServiceClient();
    const { data } = await supabase
      .from('user_integrations')
      .select('jira_domain, jira_email, jira_api_token, jira_project_key, jira_access_token, jira_cloud_id')
      .eq('user_id', userId)
      .single();
    if (data) {
      if (data.jira_access_token && data.jira_cloud_id) {
        return {
          accessToken: data.jira_access_token,
          cloudId: data.jira_cloud_id,
          domain: data.jira_domain || undefined,
          projectKey: data.jira_project_key ?? 'WAR',
        };
      }
      if (data.jira_domain && data.jira_email && data.jira_api_token) {
        return {
          domain: data.jira_domain,
          email: data.jira_email,
          apiToken: data.jira_api_token,
          projectKey: data.jira_project_key ?? 'WAR',
        };
      }
    }
  }
  return {};
}

export async function POST(request: NextRequest) {
  try {
    const {
      summary,
      description,
      priority,
      assignee,
      affectedServices,
      eventLogs,
      stakeholderMessage,
      userId,
    } = await request.json();

    if (!summary) {
      return Response.json({ error: 'Summary is required' }, { status: 400 });
    }

    const creds = await getJiraCreds(userId);

    const ticket = await createJiraTicket(
      { summary, description: description || '', priority, assignee, affectedServices, eventLogs, stakeholderMessage },
      creds
    );

    return Response.json(ticket);
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unknown error';
    console.error('Jira route error:', msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}
