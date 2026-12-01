import { createClient } from '@/lib/supabase/server';
import CatalogosManager from './manager';

export default async function CatalogosPage() {
  const supabase = await createClient();
  
  const [{ data: camisas }, { data: vastagos }, { data: motores }] = await Promise.all([
    supabase.from('camisas').select('*').order('diametro_pulgadas'),
    supabase.from('vastagos').select('*').order('diametro_mm'),
    supabase.from('motores').select('*').order('grupo')
  ]);

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-2xl font-semibold">Datos de Herramientas</h1>
      <p className="text-sm text-slate-500">Gestioná los datos para las calculadoras de herramientas.</p>
      <CatalogosManager 
        camisasIniciales={camisas ?? []} 
        vastagosIniciales={vastagos ?? []}
        motoresIniciales={motores ?? []}
      />
    </div>
  );
}