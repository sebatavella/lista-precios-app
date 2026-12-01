import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import { redirect } from 'next/navigation';
import NovedadesManager from './manager';

export default async function NovedadesPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/');

  const admin = createAdminClient();
  const [{ data: novedades }, { data: cfg }] = await Promise.all([
    admin.from('novedades').select('*').order('created_at', { ascending: false }),
    admin.from('config').select('value').eq('key', 'whatsapp_contacto').maybeSingle(),
  ]);

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Novedades y Ofertas</h1>
        <p className="text-sm text-slate-500">Lo que ven los clientes en su pantalla de inicio, y el WhatsApp de contacto.</p>
      </div>
      <NovedadesManager iniciales={novedades ?? []} whatsappInicial={String(cfg?.value ?? '').replace(/"/g, '')} />
    </div>
  );
}
