import { anthropic, WARROOM_SYSTEM_PROMPT } from '@/lib/anthropic';
import { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const { incident, logs, team } = await request.json();

    const userMessage = `INCIDENT ALERT:
Title: ${incident.title}
Severity: ${incident.severity}
Affected Services: ${incident.affected_services.join(', ')}

EVENT LOGS:
${logs}

TEAM:
${team}

Analyze this incident now. Identify root cause, cascade chain, impact, and auto-assign the right engineers based on service ownership.`;

    const stream = await anthropic.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: WARROOM_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage }],
    });

    const encoder = new TextEncoder();

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (event.type === 'content_block_delta') {
              const delta = event.delta;
              if ('text' in delta) {
                const data = JSON.stringify({ text: delta.text });
                controller.enqueue(encoder.encode(`data: ${data}\n\n`));
              }
            }
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: 'Stream error' })}\n\n`)
          );
          controller.close();
        }
      },
    });

    return new Response(readableStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch {
    return Response.json(
      { error: 'Failed to start analysis' },
      { status: 500 }
    );
  }
}
