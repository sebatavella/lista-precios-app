-- Unifica "VCE 40" (raíz suelta) dentro de la subcategoría "VCE 40" / "VCE40"
-- que está bajo "Válvulas de comando modulares".
-- Los productos, subcategorías y el grupo de descuento pasan al destino.
-- Se puede correr más de una vez.

do $$
declare
  v_dest uuid; v_orig uuid; v_res text;
begin
  -- destino: subcategoría VCE40 / VCE 40 que cuelga de "Válvulas de comando modulares"
  select c.id into v_dest
  from categorias c join categorias p on p.id = c.parent_id
  where replace(lower(c.nombre), ' ', '') = 'vce40'
    and p.nombre ilike 'v_lvulas de comando modulares%'
  limit 1;

  if v_dest is null then
    raise exception 'No encontré la subcategoría VCE40 dentro de Válvulas de comando modulares';
  end if;

  -- origen: otras categorías VCE 40 que NO sean el destino
  for v_orig in
    select id from categorias
    where replace(lower(nombre), ' ', '') = 'vce40' and id <> v_dest
  loop
    update productos  set categoria_id = v_dest where categoria_id = v_orig;
    update categorias set parent_id    = v_dest where parent_id    = v_orig;
    insert into grupo_categorias (grupo_id, categoria_id)
      select grupo_id, v_dest from grupo_categorias where categoria_id = v_orig
      on conflict do nothing;
    delete from grupo_categorias where categoria_id = v_orig;
    -- foto/configurador: se conservan los del destino y, si faltan, los del origen
    update categorias d set
      imagen_url   = coalesce(d.imagen_url, o.imagen_url),
      configurador = coalesce(d.configurador, o.configurador)
    from categorias o where d.id = v_dest and o.id = v_orig;
    delete from categorias where id = v_orig;
  end loop;

  -- color de la hoja "Lista Hydrom para imprimir" para VCE 40 (y sus hijas)
  update categorias set color = '#808080' where id = v_dest;
  update categorias set color = '#808080' where parent_id = v_dest;
end $$;

-- Verificación
select c.nombre, p.nombre as padre, c.color,
       (select count(*) from productos x where x.categoria_id = c.id) as productos,
       (select string_agg(g.nombre, ', ') from grupo_categorias gc
          join grupos_descuento g on g.id = gc.grupo_id where gc.categoria_id = c.id) as grupos
from categorias c left join categorias p on p.id = c.parent_id
where replace(lower(c.nombre), ' ', '') like 'vce40%' or c.nombre ilike 'v_lvulas de comando modulares%'
order by c.nombre;
