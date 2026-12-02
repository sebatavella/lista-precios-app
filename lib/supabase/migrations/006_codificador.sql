-- Registro de SKU de válvulas armadas (codificador) + bitácora de cambios
create table if not exists codificador_skus (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  familia text not null,                 -- ej. 'VCE40'
  codigo text unique,                    -- código del configurador (único entre todas las familias)
  nota text,
  creado_por uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_codificador_familia on codificador_skus (familia);

create table if not exists codificador_log (
  id uuid primary key default gen_random_uuid(),
  accion text not null,                  -- 'reservar' | 'anular' | 'importar'
  sku text,
  detalle jsonb,
  usuario_id uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);

-- Solo se accede desde el servidor (clave de servicio)
alter table codificador_skus enable row level security;
alter table codificador_log enable row level security;
