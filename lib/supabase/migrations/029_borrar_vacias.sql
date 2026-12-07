-- Borra las categorías sobrantes vacías: "Electroválvulas CETOP" (con sus subcategorías)
-- y "SIN CATEGORIA". Solo borra si en todo el subárbol no hay ningún producto.
-- Se puede correr más de una vez.

do $$
declare r record; v_ids uuid[];
begin
  for r in select id from categorias
            where parent_id is null
              and (lower(btrim(nombre)) in ('electroválvulas cetop', 'electrovalvulas cetop', 'sin categoria', 'sin categoría'))
  loop
    with recursive sub as (
      select id from categorias where id = r.id
      union all
      select c.id from categorias c join sub on c.parent_id = sub.id
    )
    select array_agg(id) into v_ids from sub;

    if not exists (select 1 from productos where categoria_id = any(v_ids)) then
      delete from grupo_categorias where categoria_id = any(v_ids);
      -- hijos primero, luego la raíz
      delete from categorias where id = any(v_ids) and id <> r.id;
      delete from categorias where id = r.id;
    else
      raise notice 'No se borra la categoría % porque tiene productos', r.id;
    end if;
  end loop;
end $$;

select orden, nombre as grupo from categorias where parent_id is null order by orden, nombre;
