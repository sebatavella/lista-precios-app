-- 044: búsqueda tolerante, registro de búsquedas, favoritos
create extension if not exists unaccent with schema extensions;

-- Busca por palabras en cualquier orden, sin importar mayúsculas ni acentos, en sku, nombre, tipo y descripción.
-- (security invoker: respeta los mismos permisos que la tabla productos)
create or replace function buscar_productos(q text, p_moneda text default null)
returns setof productos
language sql stable
set search_path = public, extensions
as $$
  select p.* from productos p
  where p.activo
    and (coalesce(p_moneda, '') = '' or p.moneda::text = p_moneda)
    and not exists (
      select 1 from unnest(regexp_split_to_array(trim(coalesce(q, '')), '\s+')) as t(palabra)
      where t.palabra <> ''
        and unaccent(lower(coalesce(p.sku,'') || ' ' || coalesce(p.nombre,'') || ' ' || coalesce(p.tipo,'') || ' ' || coalesce(p.descripcion,'')))
            not like '%' || unaccent(lower(t.palabra)) || '%'
    )
  order by p.nombre, p.sku
$$;

-- Qué buscan los usuarios (para ver qué falta en la lista o en la guía de aplicaciones)
create table if not exists busquedas_log (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid,
  termino text not null,
  origen text not null default 'lista',
  resultados int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_busquedas_log_fecha on busquedas_log (created_at desc);
alter table busquedas_log enable row level security;

-- Favoritos de cada usuario
create table if not exists favoritos (
  usuario_id uuid not null,
  producto_id uuid not null references productos on delete cascade,
  created_at timestamptz not null default now(),
  primary key (usuario_id, producto_id)
);
alter table favoritos enable row level security;
