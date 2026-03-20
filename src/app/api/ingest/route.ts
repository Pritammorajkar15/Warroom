import { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const secret = request.headers.get('x-warroom-secret');
    const expectedSecret = process.env.WARROOM_INGEST_SECRET;

    if (expectedSecret && secret !== expectedSecret) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { service, level, message, metadata } = body;

    if (!service || !level || !message) {
      return Response.json(
        { error: 'Missing required fields: service, level, message' },
        { status: 400 }
      );
    }

    const eventId = crypto.randomUUID();

    // Try to save to Supabase if configured
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (supabaseUrl && serviceKey) {
      try {
        const { createClient } = await import('@supabase/supabase-js');
        const supabase = createClient(supabaseUrl, serviceKey);
        await supabase.from('event_logs').insert({
          id: eventId,
          service_slug: service,
          level,
          message,
          metadata: metadata || null,
          source: 'live',
        });

        // Auto-create incident for CRITICAL or ERROR events
        if (level === 'CRITICAL' || level === 'ERROR') {
          const severity = level === 'CRITICAL' ? 'P0' : 'P1';
          // Check if there's already an open incident for this service in the last 10 minutes
          const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
          const { data: existing } = await supabase
            .from('incidents')
            .select('id')
            .eq('status', 'triggered')
            .contains('affected_services', [service])
            .gt('created_at', cutoff)
            .limit(1);

          if (!existing || existing.length === 0) {
            // Auto-assign team members whose owned services match the affected service
            const { data: teamMembers } = await supabase
              .from('team_members')
              .select('id, owns')
              .contains('owns', [service]);
            const assignedTo = (teamMembers ?? []).map((m: { id: string }) => m.id);

            await supabase.from('incidents').insert({
              title: `${service}: ${message.slice(0, 80)}`,
              severity,
              status: 'triggered',
              affected_services: [service],
              assigned_to: assignedTo,
            });
          }
        }
      } catch {
        // Continue even if DB insert fails
      }
    }

    return Response.json({ ok: true, eventId });
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400 });
  }
}
