import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  const admin = createAdminClient();
  const { data } = await admin.from('config').select('value').eq('key', 'lista_version').single();
  return NextResponse.json({ version: data?.value?.replace(/"/g, '') || '0' });
}