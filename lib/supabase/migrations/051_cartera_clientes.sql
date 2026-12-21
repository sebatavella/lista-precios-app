-- 051: Cartera de clientes (fichas de cliente sin login), etapa 1 de la unificación con el SGC 360.
-- Una ficha por empresa, con su código Bejerman. Los usuarios de la lista y los pedidos/cotizaciones
-- se cuelgan de la ficha. Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez).

create table if not exists cuentas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 1 and 160),  -- como la conocen los vendedores
  razon_social text,
  codigo_bejerman text,
  cuit text,
  direccion text,
  localidad text,
  provincia text,
  zona text,
  telefono text,
  email text,
  contacto text,
  segmento text,                -- tipo del SGC: OEM, OEMP, OEMM, OEMG, DIST, CLIFI...
  vendedor_id uuid references vendedores(id) on delete set null,
  -- Descuento para cotizar sin usuario (como un eventual de Hydrom): tipo de cliente y uno de sus %
  tipo_eventual text check (tipo_eventual is null or tipo_eventual in ('final','reventa','multimarca','fabrica')),
  descuento_pct numeric(5,2) check (descuento_pct is null or descuento_pct between 0 and 100),
  activo boolean not null default true,
  observaciones text,
  sgc_id text unique,           -- ID del cliente en el SGC 360 (para la migración)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_cuentas_bejerman on cuentas (codigo_bejerman);
create index if not exists idx_cuentas_vendedor on cuentas (vendedor_id);
create index if not exists idx_cuentas_nombre on cuentas (lower(nombre));
-- Solo se accede desde el servidor (clave de servicio): sin políticas = nadie más entra.
alter table cuentas enable row level security;

-- Usuarios de la lista que pertenecen a una ficha
alter table clientes add column if not exists cuenta_id uuid references cuentas(id) on delete set null;
create index if not exists idx_clientes_cuenta on clientes (cuenta_id) where cuenta_id is not null;

-- Pedidos y cotizaciones hechos a nombre de una ficha
alter table pedidos add column if not exists cuenta_id uuid references cuentas(id) on delete set null;
create index if not exists idx_pedidos_cuenta on pedidos (cuenta_id) where cuenta_id is not null;
