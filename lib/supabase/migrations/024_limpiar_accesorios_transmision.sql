-- Los productos de linternas, acoples, manguitos y engranajes viven en
-- "Transmisión de potencia". En "Accesorios hidráulicos" quedaron subcategorías
-- vacías duplicadas y 2 productos sueltos. Esta migración:
--  1) mueve esos 2 productos a Transmisión de potencia,
--  2) repunta los vínculos de grupos de descuento a la subcategoría equivalente,
--  3) borra las subcategorías vacías de Accesorios hidráulicos.
-- Se puede correr más de una vez.

do $$
declare
  v_acc uuid; v_tx uuid; v_dest uuid; r record; m record;
begin
  select id into v_acc from categorias where parent_id is null and btrim(nombre) ilike 'accesorios hidr_ulicos' limit 1;
  select id into v_tx  from categorias where parent_id is null and btrim(nombre) ilike 'transmisi_n de potencia' limit 1;
  if v_acc is null or v_tx is null then
    raise exception 'No encontré Accesorios hidráulicos o Transmisión de potencia';
  end if;

  -- 1) productos sueltos
  select id into v_dest from categorias where parent_id = v_tx and nombre = 'Acoples tipo estrella bomba-motor' limit 1;
  if v_dest is not null then
    update productos set categoria_id = v_dest where sku = '8.420.000.011' and categoria_id is distinct from v_dest;
  end if;
  select id into v_dest from categorias where parent_id = v_tx and nombre = 'Engranajes y accesorios' limit 1;
  if v_dest is not null then
    update productos set categoria_id = v_dest where sku = '1.000.615.002' and categoria_id is distinct from v_dest;
  end if;

  -- 2) y 3) subcategorías vacías duplicadas
  for m in
    select * from (values
      ('Acoples tipo ADA','Acoples tipo ADA'),
      ('Engranajes y accesorios','Engranajes y accesorios'),
      ('Manguitos estriados','Manguitos estriados'),
      ('Kits linterna + acople bomba-motor','Kits linterna + acople bomba-motor'),
      ('Linternas para centrales hidráulicas','Linternas'),
      ('Acoples tipo estrella bomba-motor','Acoples tipo estrella bomba-motor')
    ) as t(viejo, nuevo)
  loop
    for r in select id from categorias where parent_id = v_acc and nombre = m.viejo loop
      if not exists (select 1 from productos where categoria_id = r.id)
         and not exists (select 1 from categorias where parent_id = r.id) then
        select id into v_dest from categorias where parent_id = v_tx and nombre = m.nuevo limit 1;
        if v_dest is not null then
          insert into grupo_categorias (grupo_id, categoria_id)
            select grupo_id, v_dest from grupo_categorias where categoria_id = r.id
            on conflict do nothing;
        end if;
        delete from grupo_categorias where categoria_id = r.id;
        delete from categorias where id = r.id;
      end if;
    end loop;
  end loop;
end $$;

-- Verificación: subcategorías de ambas y cantidad de productos
select p.nombre as grupo, c.nombre as subcategoria, count(pr.id) as productos
from categorias c
join categorias p on p.id = c.parent_id
left join productos pr on pr.categoria_id = c.id
where p.parent_id is null and (p.nombre ilike 'accesorios hidr_ulicos' or p.nombre ilike 'transmisi_n de potencia')
group by 1, 2 order by 1, 2;
