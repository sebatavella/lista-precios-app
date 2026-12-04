-- Mueve los repuestos de las válvulas modulares a su subcategoría y elimina
-- las categorías raíz viejas que quedaron sueltas:
--   "Válvulas de comando modulares eléctricas VCE 40" / Repuestos VCE 40
--   "Válvulas de comando modulares VCM 60"            / Repuestos VCM 60
--   "Válvulas de comando modulares VCM 100"           / Repuestos VCM 100
-- Quedan como: Válvulas de comando modulares / VCE 40 / Repuestos VCE 40 (idem VCM).
-- Los grupos de descuento que apuntaban a la raíz vieja pasan a la subcategoría.
-- Se puede correr más de una vez.

do $$
declare
  v_modelo text; v_color text; v_dest uuid; v_orig uuid;
begin
  for v_modelo, v_color in values ('vce40', '#808080'), ('vcm60', '#404040'), ('vcm100', '#948a54') loop
    select c.id into v_dest
    from categorias c join categorias p on p.id = c.parent_id
    where replace(lower(c.nombre), ' ', '') = v_modelo
      and btrim(p.nombre) ~* '^v.lvulas de comando modulares$'
    limit 1;

    if v_dest is null then
      raise exception 'No encontré la subcategoría % dentro de Válvulas de comando modulares', v_modelo;
    end if;

    -- raíces viejas: sueltas, con el modelo al final del nombre
    for v_orig in
      select id from categorias
      where parent_id is null and id <> v_dest
        and btrim(nombre) ~* '^v.lvulas de comando modulares'
        and replace(lower(nombre), ' ', '') like '%' || v_modelo
    loop
      update productos  set categoria_id = v_dest where categoria_id = v_orig;
      update categorias set parent_id    = v_dest where parent_id    = v_orig;
      insert into grupo_categorias (grupo_id, categoria_id)
        select grupo_id, v_dest from grupo_categorias where categoria_id = v_orig
        on conflict do nothing;
      delete from grupo_categorias where categoria_id = v_orig;
      delete from categorias where id = v_orig;
    end loop;

    -- repuestos y demás hijas con el color del modelo
    update categorias set color = v_color where id = v_dest or parent_id = v_dest;
  end loop;
end $$;

-- Verificación
select coalesce(p.nombre || ' / ', '') || c.nombre as ruta, c.color,
       (select count(*) from productos x where x.categoria_id = c.id) as productos,
       (select string_agg(g.nombre, ', ') from grupo_categorias gc
          join grupos_descuento g on g.id = gc.grupo_id where gc.categoria_id = c.id) as grupos
from categorias c left join categorias p on p.id = c.parent_id
where c.nombre ~* 'comando modulares|vce 40|vcm' or p.nombre ~* 'comando modulares|vce 40|vcm'
order by 1;
