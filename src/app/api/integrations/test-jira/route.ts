import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Use credentials from request body (onboarding) or load from DB
    let domain: string | null = body.jira_domain ?? null;
    let email: string | null = body.jira_email ?? null;
    let apiToken: string | null = body.jira_api_token ?? null;
    let projectKey: string = body.jira_project_key ?? 'WAR';

    let accessToken: string | null = null;
    let cloudId: string | null = null;

    if (!domain || !email || !apiToken) {
      const auth = await getUserFromRequest(request);
      if (auth) {
        const supabase = createServiceClient();
        const { data } = await supabase
          .from('user_integrations')
          .select('jira_domain, jira_email, jira_api_token, jira_project_key, jira_access_token, jira_cloud_id')
          .eq('user_id', auth.userId)
          .single();
        domain = data?.jira_domain ?? null;
        email = data?.jira_email ?? null;
        apiToken = data?.jira_api_token ?? null;
        projectKey = data?.jira_project_key ?? 'WAR';
        accessToken = data?.jira_access_token ?? null;
        cloudId = data?.jira_cloud_id ?? null;
      }
    }

    const useOAuth = !!(accessToken && cloudId);
    const useBasic = !!(domain && email && apiToken);

    if (!useOAuth && !useBasic) {
      return Response.json({ error: 'Jira credentials not configured' }, { status: 400 });
    }

    const baseUrl = useOAuth
      ? `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3`
      : `https://${domain}/rest/api/3`;
    const authHeader = useOAuth
      ? `Bearer ${accessToken}`
      : `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

    const metaRes = await fetch(
      `${baseUrl}/issue/createmeta?projectKeys=${projectKey}&expand=projects.issuetypes`,
      { headers: { Authorization: authHeader, Accept: 'application/json' } }
    );
    const meta = await metaRes.json();
    const issueTypes: { name: string }[] = meta?.projects?.[0]?.issuetypes ?? [];
    const issueTypeName = issueTypes[0]?.name ?? 'Task';

    const res = await fetch(`${baseUrl}/issue`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          summary: 'WarRoom.ai Integration Test',
          description: {
            type: 'doc',
            version: 1,
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'WarRoom.ai connected successfully. You can delete this ticket.' }],
              },
            ],
          },
          issuetype: { name: issueTypeName },
        },
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      return Response.json({ error: `Jira returned ${res.status}: ${text}` }, { status: 400 });
    }

    const data = await res.json();
    const browseUrl = useOAuth
      ? `https://${domain || 'atlassian.net'}/browse/${data.key}`
      : `https://${domain}/browse/${data.key}`;
    return Response.json({
      ok: true,
      ticketKey: data.key,
      ticketUrl: browseUrl,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Test failed';
    return Response.json({ error: msg }, { status: 500 });
  }
}
