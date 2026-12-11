-- Logos de las marcas de la guía de aplicaciones (se suben desde Admin > Logos de marcas)
create table if not exists aplicaciones_marcas (
  marca text primary key,
  logo_url text,
  actualizado_at timestamptz not null default now()
);
alter table aplicaciones_marcas enable row level security;
