import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getActor, esStaff } from '@/lib/authz';
import CarteraManager from './manager';

// Cartera de clientes: fichas por empresa (con código Bejerman), con o sin usuario en la lista.
export default async function CarteraPage() {
  const actor = await getActor();
  if (!actor || !esStaff(actor)) redirect('/admin');
  const admin = createAdminClient();

  const [{ data: vendedores }, { data: clientes }] = await Promise.all([
    admin.from('vendedores').select('id, nombre, activo').is('distribuidor_id', null).order('nombre'),
    admin.from('clientes').select('id, email, cuenta_id, profiles!inner(nombre, rol)')
      .in('profiles.rol', ['cliente', 'distribuidor']).order('email'),
  ]);

  const usuarios = (clientes ?? []).map((c: any) => {
    const p = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
    return { id: c.id as string, email: c.email as string, nombre: (p?.nombre ?? null) as string | null, rol: p?.rol as string, cuenta_id: (c.cuenta_id ?? null) as string | null };
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Cartera de clientes</h1>
        <p className="text-sm text-slate-500">
          Una ficha por empresa, con su código Bejerman. Los vendedores de Hydrom cotizan y cargan pedidos a su nombre,
          aunque el cliente no tenga usuario. Si se lo vincula con un usuario de la lista, se usan los descuentos de ese usuario.
        </p>
      </div>
      <CarteraManager vendedores={vendedores ?? []} usuarios={usuarios} />
    </div>
  );
}
