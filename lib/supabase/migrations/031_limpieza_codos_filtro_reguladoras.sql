-- 1) Bombas con codos incluidos que estaban en "Codos y bridas" -> a sus bombas (G1A / G1B)
-- 2) Engranaje BG1A suelto -> Repuestos del Grupo 1 A
-- 3) Saca de la lista el 0.470.000.001 (se desactiva: puede estar en pedidos viejos)
-- 4) Borra la subcategoría vacía "Válvulas reguladoras de presión"
-- Se puede correr más de una vez.

do $$
declare
  v_a uuid; v_b uuid; v_rep uuid; v_ids uuid[]; r record;
begin
  select c.id into v_a from categorias c join categorias p on p.id = c.parent_id
   where c.nombre = 'Bombas hidráulicas Grupo 1 A' and p.nombre = 'Grupo 1 Serie A' limit 1;
  select c.id into v_b from categorias c join categorias p on p.id = c.parent_id
   where c.nombre = 'Bombas hidráulicas Grupo 1 B' and p.nombre = 'Grupo 1 Serie B' limit 1;
  select c.id into v_rep from categorias c join categorias p on p.id = c.parent_id
   where c.nombre ilike 'Repuestos%' and p.nombre = 'Grupo 1 Serie A' limit 1;

  if v_a is not null then
    update productos set categoria_id = v_a
     where sku in ('7.101.007.116','7.101.007.122','7.101.007.132','7.101.007.222','7.101.072.103',
                   '7.102.007.116','7.102.007.122','7.102.007.132','7.102.007.145','7.102.007.222');
  end if;
  if v_b is not null then
    update productos set categoria_id = v_b
     where sku in ('7.101.007.150','7.102.007.160','7.102.332.170');
  end if;
  if v_rep is not null then
    update productos set categoria_id = v_rep where sku = '1.000.324.045';
  end if;

  update productos set activo = false where sku = '0.470.000.001';

  for r in select id from categorias where lower(btrim(nombre)) in ('válvulas reguladoras de presión','valvulas reguladoras de presion')
  loop
    with recursive sub as (
      select id from categorias where id = r.id
      union all
      select c.id from categorias c join sub on c.parent_id = sub.id
    )
    select array_agg(id) into v_ids from sub;
    if not exists (select 1 from productos where categoria_id = any(v_ids)) then
      delete from grupo_categorias where categoria_id = any(v_ids);
      delete from categorias where id = any(v_ids) and id <> r.id;
      delete from categorias where id = r.id;
    else
      raise notice 'No se borra la categoría % porque tiene productos', r.id;
    end if;
  end loop;
end $$;

select c.nombre, count(*) as productos
from productos p join categorias c on c.id = p.categoria_id
where c.nombre like 'Codos%' and c.nombre like '%Grupo 1%' group by c.nombre;
