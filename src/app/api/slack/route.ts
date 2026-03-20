import { NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase';

async function postViaWebhook(url: string, text: string) {
  await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
}

async function postViaBotToken(botToken: string, channel: string, text: string) {
  await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${botToken}`,
    },
    body: JSON.stringify({ channel, text }),
  });
}

// Load user's Slack credentials from user_integrations, fallback to env vars
async function getSlackCreds(userId?: string | null): Promise<{
  webhookIncidents: string | null;
  webhookGeneral: string | null;
  botToken: string | null;
  channelIncidents: string;
  channelGeneral: string;
}> {
  if (userId) {
    const supabase = createServiceClient();
    const { data } = await supabase
      .from('user_integrations')
      .select('slack_webhook_url, slack_bot_token, slack_channel_incidents, slack_channel_general')
      .eq('user_id', userId)
      .single();
    if (data) {
      const channelIncidents = data.slack_channel_incidents || '#incidents';
      const channelGeneral = data.slack_channel_general || '#general';
      if (data.slack_bot_token) {
        return {
          webhookIncidents: null,
          webhookGeneral: null,
          botToken: data.slack_bot_token,
          channelIncidents,
          channelGeneral,
        };
      }
      if (data.slack_webhook_url) {
        return {
          webhookIncidents: data.slack_webhook_url,
          webhookGeneral: process.env.SLACK_WEBHOOK_GENERAL_URL ?? null,
          botToken: null,
          channelIncidents,
          channelGeneral,
        };
      }
    }
  }
  return {
    webhookIncidents: process.env.SLACK_WEBHOOK_URL ?? null,
    webhookGeneral: process.env.SLACK_WEBHOOK_GENERAL_URL ?? null,
    botToken: null,
    channelIncidents: '#incidents',
    channelGeneral: '#general',
  };
}

export async function POST(request: NextRequest) {
  try {
    const { type, incident, analysis, assignedTeam, jiraKey, duration, appUrl, userId } =
      await request.json();

    const creds = await getSlackCreds(userId);
    const hasWebhook = !!creds.webhookIncidents;
    const hasBot = !!creds.botToken;
    if (!hasWebhook && !hasBot) {
      return Response.json({ ok: true, skipped: true });
    }

    const post = async (text: string, channel?: string) => {
      if (creds.botToken) {
        await postViaBotToken(creds.botToken, channel || creds.channelIncidents, text);
      } else if (creds.webhookIncidents) {
        await postViaWebhook(creds.webhookIncidents, text);
      }
    };

    if (type === 'incident') {
      const analysisSummary = (analysis || '')
        .split('\n')
        .filter((l: string) => l.trim())
        .slice(0, 3)
        .join(' ')
        .replace(/[◈✦▲►]/g, '')
        .trim()
        .slice(0, 200);

      const services = (incident?.affected_services || []).join(', ');
      const assigned = (assignedTeam || [])
        .map((m: { name: string; owns: string[] }) => `${m.name} (${m.owns.slice(0, 2).join('/')})`)
        .join(' · ');

      const technicalMsg = [
        `🚨 *P0 INCIDENT DECLARED*`,
        `*Incident:* ${incident?.title || 'Unknown'}`,
        analysisSummary ? `*Root Cause:* ${analysisSummary}` : null,
        services ? `*Affected Services:* ${services}` : null,
        assigned ? `*Assigned:* ${assigned}` : null,
        jiraKey ? `*Jira:* ${jiraKey}` : null,
        appUrl ? `*War Room:* ${appUrl}` : null,
      ].filter(Boolean).join('\n');

      await post(technicalMsg);

      if (creds.webhookGeneral || (creds.botToken && creds.channelGeneral !== creds.channelIncidents)) {
        const stakeholderMsg = [
          `⚠️ *Service Disruption Notice*`,
          `Our ${incident?.affected_services?.[0] || 'payment'} service is experiencing issues affecting users.`,
          `Our engineering team has been automatically notified and is actively investigating.`,
          `Estimated resolution: 15 minutes.`,
          `We will update you here when resolved.`,
        ].join('\n');
        if (creds.botToken) {
          await post(stakeholderMsg, creds.channelGeneral);
        } else if (creds.webhookGeneral) {
          await postViaWebhook(creds.webhookGeneral, stakeholderMsg);
        }
      }
    } else if (type === 'resolved') {
      const resolvedMsg = `✅ *INCIDENT RESOLVED*\nDuration: ${duration || 'N/A'} · Root cause fixed · All services nominal`;
      await post(resolvedMsg);
      if (creds.webhookGeneral || (creds.botToken && creds.channelGeneral !== creds.channelIncidents)) {
        if (creds.botToken) {
          await post(resolvedMsg, creds.channelGeneral);
        } else if (creds.webhookGeneral) {
          await postViaWebhook(creds.webhookGeneral, resolvedMsg);
        }
      }
    }

    return Response.json({ ok: true });
  } catch {
    // Never break the app — Slack is optional
    return Response.json({ ok: true, skipped: true });
  }
}
