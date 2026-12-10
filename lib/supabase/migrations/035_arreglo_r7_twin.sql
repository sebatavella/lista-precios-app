-- Igual que con "Especiales (Ford/New Holland)": la importación partía "R7 twin (doble/negra)"
-- por la barra y creó "R7 twin (doble" > "negra)". Esta migración pasa los productos a la
-- categoría verdadera y borra las sobrantes. Se puede correr más de una vez.

do $$
declare
  v_m uuid; v_real uuid; v_mal uuid; v_ids uuid[];
begin
  select c.id into v_m from categorias c join categorias p on p.id = c.parent_id
   where c.nombre = 'Mangueras' and p.nombre = 'Mangueras y accesorios' limit 1;
  if v_m is null then raise notice 'No encuentro Mangueras'; return; end if;

  select id into v_real from categorias where parent_id = v_m and nombre = 'R7 twin (doble/negra)' limit 1;
  if v_real is null then
    insert into categorias (nombre, parent_id, orden) values ('R7 twin (doble/negra)', v_m, 0) returning id into v_real;
  end if;

  select id into v_mal from categorias where parent_id = v_m and nombre = 'R7 twin (doble' limit 1;
  if v_mal is not null then
    with recursive sub as (
      select id from categorias where id = v_mal
      union all
      select c.id from categorias c join sub on c.parent_id = sub.id
    )
    select array_agg(id) into v_ids from sub;

    update productos set categoria_id = v_real where categoria_id = any(v_ids);

    update categorias set imagen_url = (select imagen_url from categorias where id = v_mal)
     where id = v_real and imagen_url is null;

    delete from grupo_categorias where categoria_id = any(v_ids);
    delete from categorias where id = any(v_ids) and id <> v_mal;
    delete from categorias where id = v_mal;
  end if;
end $$;

select c.nombre, count(p.*) as productos
from categorias c left join productos p on p.categoria_id = c.id
where c.nombre like 'R7 twin%' group by c.nombre;
