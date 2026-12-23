-- 054: etapa 3 de la unificación con el SGC 360: gestiones (visitas, llamadas, WhatsApp, mail), seguimientos
-- (acciones pendientes) y rutas semanales de los viajantes. Ejecutar en Supabase -> SQL Editor
-- (se puede correr más de una vez). Requiere la 051.

-- Gestiones con clientes: visita presencial o contacto a distancia
create table if not exists visitas (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid references cuentas(id) on delete set null,
  cliente_texto text,                          -- cliente que no está en la cartera (como lo escribió el vendedor)
  vendedor_id uuid references vendedores(id) on delete set null,
  fecha date not null,
  hora time,
  tipo text not null check (tipo in ('visita','llamada','whatsapp','mail','otro')),
  visito boolean not null default false,
  contacto_efectivo boolean not null default false,
  resultado text,
  pidio_cotizacion boolean not null default false,
  pedido_directo boolean not null default false,
  observaciones text,
  proxima_accion date,
  creado_por uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  origen text not null default 'app' check (origen in ('app','sgc')),
  sgc_id text unique
);
create index if not exists idx_visitas_cuenta on visitas (cuenta_id, fecha desc);
create index if not exists idx_visitas_vendedor on visitas (vendedor_id, fecha desc);

-- Seguimientos: lo que hay que hacer con un cliente y para cuándo
create table if not exists acciones (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid references cuentas(id) on delete set null,
  cliente_texto text,
  vendedor_id uuid references vendedores(id) on delete set null,   -- responsable
  origen text not null default 'manual' check (origen in ('manual','visita','cotizacion','backoffice','cliente','sgc')),
  origen_id text,
  tipo text not null default 'Seguimiento',
  titulo text not null,
  detalle text,
  fecha_objetivo date,
  prioridad text not null default 'media' check (prioridad in ('alta','media','baja')),
  estado text not null default 'pendiente' check (estado in ('pendiente','cerrada','cancelada')),
  creado_por uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  cerrada_at timestamptz,
  cerrada_por uuid references profiles(id) on delete set null,
  nota_cierre text,
  sgc_id text unique
);
create index if not exists idx_acciones_vendedor on acciones (vendedor_id, estado, fecha_objetivo);
create index if not exists idx_acciones_cuenta on acciones (cuenta_id, estado);

-- Ruta semanal: zonas que recorre cada viajante cada semana (la define el coordinador)
create table if not exists rutas (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references vendedores(id) on delete cascade,
  semana_desde date not null check (extract(isodow from semana_desde) = 1),   -- lunes
  zonas text[] not null default '{}',
  observaciones text,
  creado_por uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sgc_id text unique,
  unique (vendedor_id, semana_desde)
);

-- Última gestión de cada ficha (security_invoker: respeta los permisos de quien consulta)
create or replace view cuentas_ultima_gestion with (security_invoker = true) as
select cuenta_id,
       max(fecha) as ultima_gestion,
       max(fecha) filter (where tipo = 'visita' and visito) as ultima_visita
from visitas where cuenta_id is not null
group by cuenta_id;

-- Solo se accede desde el servidor (clave de servicio): sin políticas = nadie más entra.
alter table visitas enable row level security;
alter table acciones enable row level security;
alter table rutas enable row level security;
revoke all on cuentas_ultima_gestion from anon, authenticated;
