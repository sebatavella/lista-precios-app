-- Todos los productos cuyo código empieza con 7.001 o 7.002 van a
-- "Bombas hidráulicas a engranaje Grupo 0".
-- El código se compara sin puntos, por si está cargado como 7.001.xxx o 7001xxx.
-- Se puede correr más de una vez.

-- 1) Vista previa: de qué categoría salen
select coalesce(c.nombre, '(sin categoría)') as categoria_actual, count(*) as productos
from productos p left join categorias c on c.id = p.categoria_id
where replace(p.sku, '.', '') ~ '^700[12]'
group by 1 order by 2 desc;

-- 2) Mover
do $$
declare v_g0 uuid;
begin
  select id into v_g0 from categorias
   where parent_id is null and btrim(nombre) ilike 'bombas hidr_ulicas a engranaje grupo 0' limit 1;
  if v_g0 is null then
    raise exception 'No encontré la categoría "Bombas hidráulicas a engranaje Grupo 0"';
  end if;

  update productos set categoria_id = v_g0
   where replace(sku, '.', '') ~ '^700[12]' and categoria_id is distinct from v_g0;
end $$;

-- 3) Verificación
select c.nombre as categoria, count(*) as productos
from productos p join categorias c on c.id = p.categoria_id
where c.nombre ilike '%grupo 0%'
group by 1;
