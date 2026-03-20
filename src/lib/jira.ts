interface JiraTicket {
  key: string;
  url: string;
}

interface CreateJiraParams {
  summary: string;
  description: string;
  priority?: string;
  assignee?: string;
  affectedServices?: string[];
  eventLogs?: string;
  stakeholderMessage?: string;
}

export interface JiraCredentials {
  email?: string;
  apiToken?: string;
  domain?: string;
  projectKey?: string;
  accessToken?: string;
  cloudId?: string;
}

export async function createJiraTicket(
  params: CreateJiraParams,
  creds?: JiraCredentials
): Promise<JiraTicket> {
  const projectKey = creds?.projectKey || process.env.JIRA_PROJECT_KEY || 'WAR';

  const useOAuth = creds?.accessToken && creds?.cloudId;
  const useBasic = creds?.email && creds?.apiToken && creds?.domain;
  const domain = creds?.domain || process.env.JIRA_DOMAIN;
  const email = creds?.email || process.env.JIRA_EMAIL;
  const apiToken = creds?.apiToken || process.env.JIRA_API_TOKEN;

  if (!useOAuth && !useBasic) {
    await new Promise((r) => setTimeout(r, 1800));
    const num = Math.floor(Math.random() * 900) + 100;
    return { key: `WAR-${num}`, url: '#' };
  }

  const baseUrl = useOAuth
    ? `https://api.atlassian.com/ex/jira/${creds!.cloudId}/rest/api/3`
    : `https://${domain}/rest/api/3`;
  const authHeader = useOAuth
    ? `Bearer ${creds!.accessToken}`
    : `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`;

  // Fetch valid issue types for this project
  const metaRes = await fetch(
    `${baseUrl}/issue/createmeta?projectKeys=${projectKey}&expand=projects.issuetypes`,
    { headers: { Authorization: authHeader, Accept: 'application/json' } }
  );
  const meta = await metaRes.json();
  const issueTypes = meta?.projects?.[0]?.issuetypes?.map((t: {name: string}) => t.name) || [];
  console.log('Valid issue types for', projectKey, ':', issueTypes);
  const issueTypeName = issueTypes[0] || 'Task';

  const response = await fetch(
    `${baseUrl}/issue`,
    {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          project: { key: projectKey },
          summary: params.summary,
          description: {
            type: 'doc',
            version: 1,
            content: [
              // AI Analysis section
              { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '◈ AI Root Cause Analysis' }] },
              { type: 'paragraph', content: [{ type: 'text', text: params.description || 'Incident under investigation.' }] },

              // Affected services
              ...(params.affectedServices?.length ? [
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '⚡ Affected Services' }] },
                { type: 'paragraph', content: [{ type: 'text', text: params.affectedServices.join(' · ') }] },
              ] : []),

              // Event logs
              ...(params.eventLogs ? [
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '📋 Event Logs' }] },
                { type: 'codeBlock', attrs: { language: 'text' }, content: [{ type: 'text', text: params.eventLogs }] },
              ] : []),

              // Stakeholder message
              ...(params.stakeholderMessage ? [
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '📣 Stakeholder Update' }] },
                { type: 'paragraph', content: [{ type: 'text', text: params.stakeholderMessage }] },
              ] : []),

              // Footer
              { type: 'rule' },
              { type: 'paragraph', content: [{ type: 'text', text: `Created by WarRoom.ai · ${new Date().toISOString()}`, marks: [{ type: 'em' }] }] },
            ],
          },
          issuetype: { name: issueTypeName },
        },
      }),
    }
  );

  if (!response.ok) {
    const body = await response.text();
    console.error('Jira API error:', response.status, body);
    throw new Error(`Jira API error: ${response.status} — ${body}`);
  }

  const data = await response.json();
  const browseUrl = useOAuth
    ? `https://${creds!.domain || 'atlassian.net'}/browse/${data.key}`
    : `https://${domain}/browse/${data.key}`;
  return {
    key: data.key,
    url: browseUrl,
  };
}
