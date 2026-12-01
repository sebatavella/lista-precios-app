import { createClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { paginaSoloAdmin } from '@/lib/authz';

export default async function VersionesPage() {
  await paginaSoloAdmin();
  const supabase = await createClient();
  
  // Traemos el historial de versiones ordenado por fecha descendente
  const { data: versiones } = await supabase
    .from('versiones_lista')
    .select('*, profiles(nombre)')
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">Historial de Versiones</h1>
        <Link href="/admin/productos/importar" className="btn-primary">Nueva Importación</Link>
      </div>

      <div className="card">
        {(!versiones || versiones.length === 0) ? (
          <p className="text-center py-8 text-slate-400">Aún no hay versiones registradas.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {versiones.map(v => (
              <li key={v.id} className="py-4 flex gap-4">
                <div className="w-20 flex-shrink-0 text-center">
                  <div className="text-lg font-bold text-brand">Rev. {v.version}</div>
                  <div className="text-[10px] text-slate-400 uppercase">Versión</div>
                </div>
                <div className="flex-1">
                  <p className="text-sm text-slate-800">{v.resumen_cambios || 'Sin resumen de cambios.'}</p>
                  <div className="text-xs text-slate-500 mt-1 flex gap-3">
                    <span>{new Date(v.created_at).toLocaleString('es-AR')}</span>
                    <span>·</span>
                    <span>Por: {v.profiles?.nombre || 'Admin'}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}