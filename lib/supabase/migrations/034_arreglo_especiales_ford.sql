-- La importación partía "Especiales (Ford/New Holland)" por la barra y creó
-- "Especiales (Ford" > "New Holland)". Los productos Ford quedaron ahí y la categoría
-- verdadera "Especiales (Ford/New Holland)" quedó vacía.
-- Esta migración pasa los productos a la verdadera y borra las categorías sobrantes.
-- Se puede correr más de una vez.

do $$
declare
  v_g uuid; v_real uuid; v_mal uuid; v_ids uuid[];
begin
  select c.id into v_g from categorias c join categorias p on p.id = c.parent_id
   where c.nombre = 'Grupo 1 Serie A' and p.nombre = 'A engranaje' limit 1;
  if v_g is null then raise notice 'No encuentro Grupo 1 Serie A'; return; end if;

  select id into v_real from categorias where parent_id = v_g and nombre = 'Especiales (Ford/New Holland)' limit 1;
  if v_real is null then
    insert into categorias (nombre, parent_id, orden) values ('Especiales (Ford/New Holland)', v_g, 0) returning id into v_real;
  end if;

  select id into v_mal from categorias where parent_id = v_g and nombre = 'Especiales (Ford' limit 1;
  if v_mal is not null then
    with recursive sub as (
      select id from categorias where id = v_mal
      union all
      select c.id from categorias c join sub on c.parent_id = sub.id
    )
    select array_agg(id) into v_ids from sub;

    update productos set categoria_id = v_real where categoria_id = any(v_ids);

    -- si la verdadera no tiene foto y la mal creada sí, se la pasa
    update categorias set imagen_url = (select imagen_url from categorias where id = v_mal)
     where id = v_real and imagen_url is null;

    delete from grupo_categorias where categoria_id = any(v_ids);
    delete from categorias where id = any(v_ids) and id <> v_mal;
    delete from categorias where id = v_mal;
  end if;
end $$;

select c.nombre, count(p.*) as productos
from categorias c left join productos p on p.categoria_id = c.id
where c.nombre like 'Especiales (Ford%' group by c.nombre;
