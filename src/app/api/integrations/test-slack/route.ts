import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Use credentials from request body (onboarding — not yet saved)
    // or fall back to the user's saved row
    let webhookUrl: string | null = body.slack_webhook_url ?? null;
    let channel: string = body.slack_channel_incidents ?? '#incidents';

    let botToken: string | null = null;
    if (!webhookUrl) {
      const auth = await getUserFromRequest(request);
      if (auth) {
        const supabase = createServiceClient();
        const { data } = await supabase
          .from('user_integrations')
          .select('slack_webhook_url, slack_bot_token, slack_channel_incidents')
          .eq('user_id', auth.userId)
          .single();
        webhookUrl = data?.slack_webhook_url ?? null;
        botToken = data?.slack_bot_token ?? null;
        channel = data?.slack_channel_incidents ?? '#incidents';
      }
    }

    const msg = `🔔 *WarRoom.ai connected successfully!* You'll receive incident alerts in ${channel}.`;

    if (botToken) {
      const res = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${botToken}` },
        body: JSON.stringify({ channel, text: msg }),
      });
      const data = await res.json();
      if (!data.ok) return Response.json({ error: data.error || 'Slack API error' }, { status: 400 });
      return Response.json({ ok: true });
    }

    if (!webhookUrl) {
      return Response.json({ error: 'No Slack webhook or OAuth configured' }, { status: 400 });
    }

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: msg }),
    });

    if (!res.ok) {
      const text = await res.text();
      return Response.json({ error: `Slack returned ${res.status}: ${text}` }, { status: 400 });
    }

    return Response.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Test failed';
    return Response.json({ error: msg }, { status: 500 });
  }
}
