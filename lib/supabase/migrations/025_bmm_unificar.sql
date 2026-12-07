-- BMM: sacar los productos que no son BMM de la categoría "BMM" y dejar una sola
-- subcategoría BMM ("BMM altas revoluciones") con todos los motores 8.500.0xx.2xx.
-- Se puede correr más de una vez.

do $$
declare v_mo uuid; v_bmm uuid; v_alta uuid; v_dest uuid;
begin
  select id into v_mo from categorias where parent_id is null and btrim(nombre) ilike 'motores hidr_ulicos orbitales' limit 1;
  if v_mo is null then raise exception 'No encontré Motores hidráulicos orbitales'; end if;
  select id into v_alta from categorias where parent_id = v_mo and nombre = 'BMM altas revoluciones' limit 1;
  select id into v_bmm  from categorias where parent_id = v_mo and nombre = 'BMM' limit 1;

  -- productos sueltos a su lugar
  select id into v_dest from categorias where parent_id = v_mo and nombre = 'BM5 reforzado línea pesada' limit 1;
  update productos set categoria_id = v_dest where sku = '8.505.400.808' and v_dest is not null;
  select id into v_dest from categorias where parent_id = v_mo and nombre = 'BMR compacto' limit 1;
  update productos set categoria_id = v_dest where sku = '8.512.100.734' and v_dest is not null;
  select id into v_dest from categorias where parent_id = v_mo and nombre = 'Accesorios motores orbitales' limit 1;
  update productos set categoria_id = v_dest where sku = '8.500.000.034' and v_dest is not null;

  -- todos los BMM (8.500.0xx.2xx) a la subcategoría BMM
  if v_alta is not null then
    update productos set categoria_id = v_alta
     where sku ~ '^8\.500\.0[0-9]{2}\.2[0-9]{2}$' and categoria_id is distinct from v_alta;
  end if;

  -- borrar "BMM" si quedó vacía
  if v_bmm is not null and v_alta is not null
     and not exists (select 1 from productos where categoria_id = v_bmm)
     and not exists (select 1 from categorias where parent_id = v_bmm) then
    insert into grupo_categorias (grupo_id, categoria_id)
      select grupo_id, v_alta from grupo_categorias where categoria_id = v_bmm
      on conflict do nothing;
    delete from grupo_categorias where categoria_id = v_bmm;
    delete from categorias where id = v_bmm;
  end if;
end $$;

-- Verificación
select c.nombre as subcategoria, count(p.id) as productos
from categorias c
join categorias par on par.id = c.parent_id
left join productos p on p.categoria_id = c.id
where par.nombre ilike 'motores hidr_ulicos orbitales'
group by 1 order by 1;
