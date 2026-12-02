-- 1) Asociar categorías con configuradores
alter table categorias add column if not exists configurador text
  check (configurador in ('bombas','vcd','vce','vcm','cetop'));

-- 2) Solicitudes de código y precio (combinaciones que no están en la lista)
create table if not exists solicitudes_configurador (
  id uuid primary key default gen_random_uuid(),
  configurador text not null check (configurador in ('bombas','vcd','vce','vcm','cetop')),
  codigo text not null,
  cliente_id uuid references clientes on delete set null,
  notas text,
  estado text not null default 'pendiente' check (estado in ('pendiente','resuelta','rechazada')),
  producto_id uuid references productos on delete set null,
  motivo_rechazo text,
  created_at timestamptz not null default now(),
  resuelta_at timestamptz
);
create index if not exists idx_solicitudes_estado on solicitudes_configurador (estado);
create index if not exists idx_solicitudes_codigo on solicitudes_configurador (configurador, codigo);
-- un mismo cliente no repite una solicitud pendiente de la misma combinación
create unique index if not exists uq_solicitud_pendiente
  on solicitudes_configurador (configurador, codigo, cliente_id) where estado = 'pendiente';

-- Solo se accede desde el servidor (clave de servicio): sin políticas = nadie más entra
alter table solicitudes_configurador enable row level security;
