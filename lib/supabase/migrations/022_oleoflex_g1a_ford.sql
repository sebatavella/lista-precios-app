-- Bombas Grupo 1 Serie A:
--   "Línea Oleoflex Grupo 1AE" (la que tiene las bombas para Ford / New Holland)
--        -> pasa a llamarse "Especiales (Ford/New Holland)"
--   "Línea Oleoflex Grupo 1 AE" (la vacía, con espacio) -> queda como "Línea Oleoflex Grupo 1AE"
--        y es donde van a caer las 7.111 / 7.112 al importar.
-- Además: toda subcategoría sin color hereda el de su categoría padre.
-- Se puede correr más de una vez.

do $$
declare
  v_g1a uuid; v_ford_viejo uuid; v_ford_dest uuid; v_oleo uuid;
begin
  select id into v_g1a from categorias
   where parent_id is null and btrim(nombre) ilike 'bombas hidr_ulicas a engranaje grupo 1 serie a' limit 1;
  if v_g1a is null then raise exception 'No encontré Bombas ... Grupo 1 Serie A'; end if;

  select id into v_ford_viejo from categorias
   where parent_id = v_g1a and btrim(nombre) = 'Línea Oleoflex Grupo 1AE' limit 1;
  select id into v_ford_dest from categorias
   where parent_id = v_g1a and btrim(nombre) ilike 'especiales (ford/new holland)' limit 1;
  select id into v_oleo from categorias
   where parent_id = v_g1a and btrim(nombre) = 'Línea Oleoflex Grupo 1 AE' limit 1;

  -- 1) la de las Ford pasa a "Especiales (Ford/New Holland)"
  if v_ford_viejo is not null then
    if v_ford_dest is not null and v_ford_dest <> v_ford_viejo then
      -- ya existía una con ese nombre: se unifican
      update productos  set categoria_id = v_ford_dest where categoria_id = v_ford_viejo;
      update categorias set parent_id    = v_ford_dest where parent_id    = v_ford_viejo;
      insert into grupo_categorias (grupo_id, categoria_id)
        select grupo_id, v_ford_dest from grupo_categorias where categoria_id = v_ford_viejo
        on conflict do nothing;
      delete from grupo_categorias where categoria_id = v_ford_viejo;
      delete from categorias where id = v_ford_viejo;
    else
      update categorias set nombre = 'Especiales (Ford/New Holland)' where id = v_ford_viejo;
    end if;
  end if;

  -- 2) la vacía toma el nombre definitivo "Línea Oleoflex Grupo 1AE"
  if v_oleo is not null then
    update categorias set nombre = 'Línea Oleoflex Grupo 1AE' where id = v_oleo;
  end if;
end $$;

-- 3) Subcategorías sin color heredan el de su padre (dos pasadas por si hay 3 niveles)
update categorias c set color = p.color
from categorias p
where c.parent_id = p.id and c.color is null and p.color is not null;
update categorias c set color = p.color
from categorias p
where c.parent_id = p.id and c.color is null and p.color is not null;

-- Verificación
select coalesce(p.nombre || ' / ', '') || c.nombre as categoria, c.color,
       (select count(*) from productos x where x.categoria_id = c.id) as productos
from categorias c left join categorias p on p.id = c.parent_id
where p.nombre ilike 'bombas hidr_ulicas a engranaje grupo 1 serie a' or c.nombre ilike 'bombas hidr_ulicas a engranaje grupo 1 serie a'
order by 1;
