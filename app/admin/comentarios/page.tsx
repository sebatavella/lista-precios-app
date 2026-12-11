import { redirect } from 'next/navigation';
import { getActor, esStaff } from '@/lib/authz';
import { createAdminClient } from '@/lib/supabase/admin';
import ComentariosManager from './manager';

export default async function ComentariosPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/admin');
  const admin = createAdminClient();
  const { data } = await admin.from('comentarios').select('*').order('created_at', { ascending: false }).limit(500);
  return (
    <div className="space-y-4 max-w-5xl">
      <h1 className="text-2xl font-semibold">Comentarios de los usuarios</h1>
      <p className="text-sm text-slate-500">Errores, mejoras y otros comentarios que dejan los usuarios desde el botón "Comentarios". Marcá cada uno como en curso, resuelto o descartado.</p>
      <ComentariosManager inicial={data ?? []} />
    </div>
  );
}
