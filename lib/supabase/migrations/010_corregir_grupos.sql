-- Corrige los grupos creados con la 009 original (nombres de categorías que no coincidían).
-- Ejecutar UNA vez en Supabase -> SQL Editor. No toca los escalones ni las asignaciones a clientes.
-- Si la 009 ya se corrió con la versión corregida, esto no cambia nada.

create or replace function pg_temp.cat(p text) returns uuid language sql as $$
  select case
    when nullif(split_part(p, '/', 2), '') is null then
      (select id from categorias where parent_id is null and lower(btrim(nombre)) = lower(btrim(split_part(p, '/', 1))) limit 1)
    else
      (select c.id from categorias c join categorias r on r.id = c.parent_id and r.parent_id is null
        where lower(btrim(r.nombre)) = lower(btrim(split_part(p, '/', 1)))
          and lower(btrim(c.nombre)) = lower(btrim(split_part(p, '/', 2))) limit 1)
  end;
$$;

create or replace function pg_temp.agregar(p_grupo text, p_cat text) returns void language sql as $$
  insert into grupo_categorias (grupo_id, categoria_id)
  select g.id, pg_temp.cat(p_cat) from grupos_descuento g
  where g.nombre = p_grupo and pg_temp.cat(p_cat) is not null
  on conflict do nothing;
$$;

-- Bombas a engranaje: suma las bombas de camión volcador
select pg_temp.agregar('Bombas a engranaje', 'Bombas hidráulicas para camión volcador y alta presión');

-- Kits: suma los kits del Grupo 2
select pg_temp.agregar('Kits de reparación de bombas a engranaje', 'Bombas hidráulicas a engranaje Grupo 2 Serie B y Serie C/Kits de reparación');

-- Tubos y barras
select pg_temp.agregar('Tubos y barras', 'Cilindros hidráulicos/Tubos de acero sin costura norma DIN bruñidos');
select pg_temp.agregar('Tubos y barras', 'Cilindros hidráulicos/Barras de acero SAE 1045 rectificadas, cromadas y pulidas');

-- Filtros: se saca la raíz completa (incluye Contadores de partículas) y se listan las subcategorías
delete from grupo_categorias
where grupo_id = (select id from grupos_descuento where nombre = 'Filtros hidráulicos')
  and categoria_id = pg_temp.cat('Filtros hidráulicos');
select pg_temp.agregar('Filtros hidráulicos', c) from unnest(array[
  'Filtros hidráulicos/Filtros de aire','Filtros hidráulicos/Filtros de presión','Filtros hidráulicos/Filtros de retorno',
  'Filtros hidráulicos/Filtros de succión - retorno','Filtros hidráulicos/Filtros de succión lateral tanque',
  'Filtros hidráulicos/Filtros de succión malla metálica','Filtros hidráulicos/Filtros de succión spin on',
  'Filtros hidráulicos/Filtros magneto-mecánicos','Filtros hidráulicos/Filtros varios','Filtros hidráulicos de succión']) as c;

-- Verificación
select g.nombre, count(distinct gc.categoria_id) as categorias
from grupos_descuento g left join grupo_categorias gc on gc.grupo_id = g.id
group by g.nombre order by g.nombre;
