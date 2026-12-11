import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import GrillaProductos from '../components/GrillaProductos';
import BotonVolver from '../components/BotonVolver';

export default async function FavoritosPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: favs } = await createAdminClient().from('favoritos').select('producto_id, created_at')
    .eq('usuario_id', user?.id ?? '').order('created_at', { ascending: false });
  const ids = (favs ?? []).map(f => f.producto_id);
  // Se leen con la sesión del usuario para respetar sus precios y permisos
  const { data: prods } = ids.length ? await supabase.from('productos').select('*').eq('activo', true).in('id', ids) : { data: [] as any[] };
  const orden = new Map(ids.map((id, i) => [id, i]));
  const productos = (prods ?? []).sort((a: any, b: any) => (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0));

  return (
    <div className="space-y-4">
      <BotonVolver href="/cliente/home" />
      <div>
        <h1 className="text-2xl font-semibold">Mis favoritos</h1>
        <p className="text-sm text-slate-500">Marcá con el corazón (♡) los productos que comprás seguido y los tenés siempre a mano. Para repetir un pedido anterior, andá a "Mis pedidos".</p>
      </div>
      {productos.length === 0
        ? <div className="card text-center text-slate-400 py-10">Todavía no marcaste ningún favorito.</div>
        : <GrillaProductos productos={productos} />}
    </div>
  );
}
