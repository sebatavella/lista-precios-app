-- 055: mejoras de CRM 1 y 2: clasificación ABC de la cartera (con categoría manual opcional) y último contacto
-- efectivo de cada ficha, para la frecuencia de contacto y los clientes atrasados.
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez). Requiere la 054.

-- A, B o C fijada a mano; vacía = automática por lo facturado en 12 meses (Bejerman)
alter table cuentas add column if not exists categoria_manual text check (categoria_manual is null or categoria_manual in ('A','B','C'));

-- Última gestión, última visita presencial y último contacto efectivo (cualquier medio) de cada ficha
create or replace view cuentas_ultima_gestion with (security_invoker = true) as
select cuenta_id,
       max(fecha) as ultima_gestion,
       max(fecha) filter (where tipo = 'visita' and visito) as ultima_visita,
       max(fecha) filter (where contacto_efectivo or (tipo = 'visita' and visito)) as ultimo_contacto
from visitas where cuenta_id is not null
group by cuenta_id;
revoke all on cuentas_ultima_gestion from anon, authenticated;
