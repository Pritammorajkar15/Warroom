import { NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const since = request.nextUrl.searchParams.get('since');
  const service = request.nextUrl.searchParams.get('service');
  const window = request.nextUrl.searchParams.get('window'); // minutes

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceKey) {
    return Response.json([]);
  }

  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(supabaseUrl, serviceKey);

    let query = supabase
      .from('event_logs')
      .select('id, service_slug, level, message, metadata, created_at')
      .eq('source', 'live')
      .order('created_at', { ascending: true })
      .limit(100);

    if (service) {
      query = query.eq('service_slug', service);
    }

    if (since) {
      query = query.gt('created_at', since);
    } else if (window) {
      const cutoff = new Date(Date.now() - parseInt(window) * 60 * 1000).toISOString();
      query = query.gt('created_at', cutoff);
    } else {
      // Only return events from last 60 seconds on initial load
      const cutoff = new Date(Date.now() - 60 * 1000).toISOString();
      query = query.gt('created_at', cutoff);
    }

    const { data, error } = await query;

    if (error) return Response.json([]);

    return Response.json(data || []);
  } catch {
    return Response.json([]);
  }
}
