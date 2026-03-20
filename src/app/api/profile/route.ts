import { NextRequest } from 'next/server';
import { createServiceClient, getUserFromRequest } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const supabase = createServiceClient();
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*, organizations(*)')
    .eq('id', auth.userId)
    .single();

  if (error) return Response.json({ error: 'Profile not found' }, { status: 404 });
  return Response.json(profile);
}

export async function POST(request: NextRequest) {
  const auth = await getUserFromRequest(request);
  if (!auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json();
  const { account_type, full_name, phone, company_name, role_title } = body;

  if (!account_type || !full_name) {
    return Response.json({ error: 'account_type and full_name are required' }, { status: 400 });
  }

  const supabase = createServiceClient();
  let orgId: string | null = null;

  // Upsert profile first — org.owner_id and org_members.user_id reference profiles(id)
  const { error: profileUpsertError } = await supabase
    .from('profiles')
    .upsert({
      id: auth.userId,
      account_type,
      full_name,
      phone: phone || null,
      company_name: company_name || null,
      role_title: role_title || null,
      org_id: null,
    })
    .select('id');

  if (profileUpsertError) {
    return Response.json({ error: 'Failed to create profile' }, { status: 500 });
  }

  // For organization accounts: create org (profile must exist for owner_id FK)
  if (account_type === 'organization' && company_name) {
    const slug = company_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50);

    const uniqueSlug = `${slug}-${Math.random().toString(36).slice(2, 7)}`;

    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .insert({ name: company_name, slug: uniqueSlug, owner_id: auth.userId })
      .select()
      .single();

    if (orgError) {
      return Response.json({ error: 'Failed to create organization' }, { status: 500 });
    }

    orgId = org.id;

    await supabase.from('org_members').insert({
      org_id: orgId,
      user_id: auth.userId,
      role: 'owner',
    });
  }

  if (orgId) {
    await supabase.from('profiles').update({ org_id: orgId }).eq('id', auth.userId);
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*, organizations(*)')
    .eq('id', auth.userId)
    .single();

  if (profileError) return Response.json({ error: 'Profile not found' }, { status: 500 });
  return Response.json(profile);
}
