-- Unifica "VCM 60" y "VCM 100" (categorías sueltas) dentro de las subcategorías
-- del mismo nombre que cuelgan de "Válvulas de comando modulares".
-- Productos, subcategorías y grupos de descuento pasan al destino.
-- Se puede correr más de una vez.

do $$
declare
  v_modelo text; v_color text; v_dest uuid; v_orig uuid;
begin
  for v_modelo, v_color in values ('vcm60', '#404040'), ('vcm100', '#948a54') loop
    select c.id into v_dest
    from categorias c join categorias p on p.id = c.parent_id
    where replace(lower(c.nombre), ' ', '') = v_modelo
      and p.nombre ilike 'v_lvulas de comando modulares%'
    limit 1;

    if v_dest is null then
      raise exception 'No encontré la subcategoría % dentro de Válvulas de comando modulares', v_modelo;
    end if;

    for v_orig in
      select id from categorias
      where replace(lower(nombre), ' ', '') = v_modelo and id <> v_dest
    loop
      update productos  set categoria_id = v_dest where categoria_id = v_orig;
      update categorias set parent_id    = v_dest where parent_id    = v_orig;
      insert into grupo_categorias (grupo_id, categoria_id)
        select grupo_id, v_dest from grupo_categorias where categoria_id = v_orig
        on conflict do nothing;
      delete from grupo_categorias where categoria_id = v_orig;
      update categorias d set
        imagen_url   = coalesce(d.imagen_url, o.imagen_url),
        configurador = coalesce(d.configurador, o.configurador)
      from categorias o where d.id = v_dest and o.id = v_orig;
      delete from categorias where id = v_orig;
    end loop;

    update categorias set color = v_color where id = v_dest or parent_id = v_dest;
  end loop;
end $$;

-- Verificación
select c.nombre, p.nombre as padre, c.color,
       (select count(*) from productos x where x.categoria_id = c.id) as productos,
       (select string_agg(g.nombre, ', ') from grupo_categorias gc
          join grupos_descuento g on g.id = gc.grupo_id where gc.categoria_id = c.id) as grupos
from categorias c left join categorias p on p.id = c.parent_id
where replace(lower(c.nombre), ' ', '') ~ '^vc[em](40|60|100)'
order by c.nombre;
