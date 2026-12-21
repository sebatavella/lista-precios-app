-- 052: datos de Bejerman de los clientes de la cartera (etapa 2 de la unificación con el SGC 360).
-- Los carga cada hora lista_bejerman.py en la PC de Coordinación (con las mismas consultas que crm_bejerman.py),
-- de las bases Hydrom (SBDAHYD) y Prueba (SBDAPRHY). Solo lectura para la app: la lista nunca escribe en Bejerman.
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez). Requiere la 051.

create table if not exists bej_clientes (
  base text not null,                 -- 'Hydrom' o 'Prueba'
  cod text not null,                  -- código de cliente en esa base
  cuenta_id uuid references cuentas(id) on delete cascade,
  razsoc text, fantasia text, cuit text, loc text, prov text, direc text, tel text, mail text, contacto text,
  vendedor text, zona text, habilitado boolean,
  ultima_fc date,
  neto_anio numeric(16,2) not null default 0,       -- facturado neto sin IVA, en pesos (las NC restan)
  neto_anio_ant numeric(16,2) not null default 0,
  neto_12m numeric(16,2) not null default 0,
  np_pendiente numeric(16,2) not null default 0,    -- importe pendiente de entrega en notas de pedido
  primary key (base, cod)
);
create index if not exists idx_bej_clientes_cuenta on bej_clientes (cuenta_id);

create table if not exists bej_np (
  base text not null, cod text not null,
  cuenta_id uuid references cuentas(id) on delete cascade,
  np text not null, reng int, femision date, fentrega date,
  codigo text, descr text, um text,
  cantidad numeric(14,3), pendiente numeric(14,3), precio numeric(16,2),
  importe numeric(16,2), importe_pend numeric(16,2),
  usd boolean not null default false,  -- la NP se hizo en dólares (los importes están convertidos a pesos)
  vendedor text
);
create index if not exists idx_bej_np_cuenta on bej_np (cuenta_id, femision desc);

create table if not exists bej_facturas (
  base text not null, cod text not null,
  cuenta_id uuid references cuentas(id) on delete cascade,
  tipo text, nro text, fecha date, neto numeric(16,2)
);
create index if not exists idx_bej_facturas_cuenta on bej_facturas (cuenta_id, fecha desc);

-- Última carga (una sola fila)
create table if not exists bej_sync (
  id int primary key default 1 check (id = 1),
  generado timestamptz not null,
  fuente text,
  resumen jsonb
);

-- Solo se accede desde el servidor (clave de servicio): sin políticas = nadie más entra.
alter table bej_clientes enable row level security;
alter table bej_np enable row level security;
alter table bej_facturas enable row level security;
alter table bej_sync enable row level security;

-- Reemplaza toda la foto de Bejerman en una sola transacción (si algo falla, queda la carga anterior).
-- p = {generado, fuente, clientes: [...], np: [...], facturas: [...]} con las mismas claves que las columnas.
create or replace function bej_cargar(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n_cli int; n_np int; n_fc int;
begin
  delete from bej_np where true;
  delete from bej_facturas where true;
  delete from bej_clientes where true;

  insert into bej_clientes (base, cod, cuenta_id, razsoc, fantasia, cuit, loc, prov, direc, tel, mail, contacto,
                            vendedor, zona, habilitado, ultima_fc, neto_anio, neto_anio_ant, neto_12m, np_pendiente)
  select base, cod, cuenta_id, razsoc, fantasia, cuit, loc, prov, direc, tel, mail, contacto,
         vendedor, zona, habilitado, ultima_fc, coalesce(neto_anio, 0), coalesce(neto_anio_ant, 0),
         coalesce(neto_12m, 0), coalesce(np_pendiente, 0)
  from jsonb_populate_recordset(null::bej_clientes, coalesce(p->'clientes', '[]'));
  get diagnostics n_cli = row_count;

  insert into bej_np (base, cod, cuenta_id, np, reng, femision, fentrega, codigo, descr, um,
                      cantidad, pendiente, precio, importe, importe_pend, usd, vendedor)
  select base, cod, cuenta_id, np, reng, femision, fentrega, codigo, descr, um,
         cantidad, pendiente, precio, importe, importe_pend, coalesce(usd, false), vendedor
  from jsonb_populate_recordset(null::bej_np, coalesce(p->'np', '[]'));
  get diagnostics n_np = row_count;

  insert into bej_facturas (base, cod, cuenta_id, tipo, nro, fecha, neto)
  select base, cod, cuenta_id, tipo, nro, fecha, neto
  from jsonb_populate_recordset(null::bej_facturas, coalesce(p->'facturas', '[]'));
  get diagnostics n_fc = row_count;

  insert into bej_sync (id, generado, fuente, resumen)
  values (1, coalesce((p->>'generado')::timestamptz, now()), p->>'fuente',
          jsonb_build_object('clientes', n_cli, 'np', n_np, 'facturas', n_fc))
  on conflict (id) do update set generado = excluded.generado, fuente = excluded.fuente, resumen = excluded.resumen;

  return jsonb_build_object('clientes', n_cli, 'np', n_np, 'facturas', n_fc);
end;
$$;
revoke execute on function bej_cargar(jsonb) from public, anon, authenticated;
grant execute on function bej_cargar(jsonb) to service_role;
