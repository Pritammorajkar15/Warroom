import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

function getSupabase() {
  return createServiceClient();
}

// Build the scope filter for a query based on user auth
function scopeFilter(auth: { userId: string; orgId: string | null }) {
  // If org: match org_id. If individual: match user_id.
  if (auth.orgId) return { column: 'org_id', value: auth.orgId };
  return { column: 'user_id', value: auth.userId };
}

export async function GET(request: NextRequest) {
  const supabase = getSupabase();
  const auth = await getUserFromRequest(request);

  try {
    let query = supabase
      .from('incidents')
      .select('*')
      .order('created_at', { ascending: false });

    if (auth) {
      const { column, value } = scopeFilter(auth);
      query = query.eq(column, value);
    }

    const { data, error } = await query;
    if (error) throw error;
    return Response.json(data || []);
  } catch {
    return Response.json([]);
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { title, severity, affected_services } = body;

  if (!title || !severity) {
    return Response.json({ error: 'Title and severity required' }, { status: 400 });
  }

  const supabase = getSupabase();
  const auth = await getUserFromRequest(request);

  const record: Record<string, unknown> = {
    title,
    severity,
    affected_services: affected_services || [],
    status: 'triggered',
  };

  if (auth) {
    if (auth.orgId) record.org_id = auth.orgId;
    else record.user_id = auth.userId;
  }

  try {
    const { data, error } = await supabase
      .from('incidents')
      .insert(record)
      .select()
      .single();

    if (error) throw error;
    return Response.json(data);
  } catch {
    // Return mock incident if DB not configured
    return Response.json({
      id: crypto.randomUUID(),
      title,
      severity,
      status: 'triggered',
      affected_services: affected_services || [],
      created_at: new Date().toISOString(),
    });
  }
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const { id, ...fields } = body;

  if (!id) return Response.json({ error: 'id required' }, { status: 400 });

  // Remove fields that shouldn't be updated directly
  delete fields.org_id;
  delete fields.user_id;
  delete fields.created_at;

  // Manage resolved_at based on status transition
  if (fields.status === 'resolved' && !fields.resolved_at) {
    fields.resolved_at = new Date().toISOString();
  } else if (fields.status && fields.status !== 'resolved') {
    fields.resolved_at = null;
  }

  const supabase = getSupabase();
  const auth = await getUserFromRequest(request);

  try {
    let query = supabase
      .from('incidents')
      .update(fields)
      .eq('id', id);

    // Scope update to user's data
    if (auth) {
      if (auth.orgId) query = query.eq('org_id', auth.orgId);
      else query = query.eq('user_id', auth.userId);
    }

    const { data, error } = await query.select().single();
    if (error) throw error;
    return Response.json(data);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Update failed';
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const body = await request.json();
  // Supports single: { id: string } or bulk: { ids: string[] }
  const ids: string[] = body.ids ?? (body.id ? [body.id] : []);

  if (ids.length === 0) {
    return Response.json({ error: 'id or ids required' }, { status: 400 });
  }

  const supabase = getSupabase();
  const auth = await getUserFromRequest(request);

  try {
    let query = supabase.from('incidents').delete().in('id', ids);

    if (auth) {
      if (auth.orgId) query = query.eq('org_id', auth.orgId);
      else query = query.eq('user_id', auth.userId);
    }

    const { error } = await query;
    if (error) throw error;
    return Response.json({ ok: true, deleted: ids.length });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Delete failed';
    return Response.json({ error: msg }, { status: 500 });
  }
}
