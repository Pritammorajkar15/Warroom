import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getUserFromRequest } from '@/lib/supabase';

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getUserFromRequest(request);
    const supabase = getSupabase();
    let query = supabase
      .from('team_members')
      .select('*')
      .order('created_at', { ascending: true });

    if (auth) {
      if (auth.orgId) {
        query = query.eq('org_id', auth.orgId);
      } else {
        query = query.eq('user_id', auth.userId);
      }
    }

    const { data, error } = await query;
    if (error) throw error;
    return Response.json(data || []);
  } catch {
    return Response.json([], { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getUserFromRequest(request);
    if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const { name, handle, role, avatar, status, owns, description } = body;
    if (!name || !handle || !role) {
      return Response.json({ error: 'name, handle and role are required' }, { status: 400 });
    }

    const scope = auth.orgId
      ? { org_id: auth.orgId, user_id: auth.userId }
      : { user_id: auth.userId };

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('team_members')
      .insert({
        ...scope,
        name,
        handle,
        role,
        avatar: avatar || initials(name),
        status: status || 'online',
        owns: owns || [],
        description: description || null,
      })
      .select()
      .single();
    if (error) throw error;
    return Response.json(data);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...fields } = body;
    if (!id) return Response.json({ error: 'id required' }, { status: 400 });
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('team_members')
      .update(fields)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return Response.json(data);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return Response.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { id } = await request.json();
    if (!id) return Response.json({ error: 'id required' }, { status: 400 });
    const supabase = getSupabase();
    const { error } = await supabase.from('team_members').delete().eq('id', id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    return Response.json({ error: msg }, { status: 500 });
  }
}

function initials(name: string) {
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}
