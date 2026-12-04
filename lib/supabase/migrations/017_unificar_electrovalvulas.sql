-- Unifica las electroválvulas en una sola categoría raíz:
--   Electroválvulas
--     ├─ CETOP 3
--     ├─ CETOP 5
--     └─ Accesorios para electroválvulas   (antes estaba dentro de CETOP 5)
-- Los productos no se tocan: cada categoría conserva los suyos.
-- Se puede correr más de una vez.

do $$
declare
  v_raiz uuid; v_c3 uuid; v_c5 uuid; v_acc uuid; v_grupo uuid;
begin
  -- raíces actuales (sueltas)
  select id into v_c5 from categorias
   where parent_id is null and btrim(nombre) ~* '^electrov.lvulas cetop( 5)?$' limit 1;
  select id into v_c3 from categorias
   where parent_id is null and btrim(nombre) ~* '^electrov.lvulas cetop 3$' limit 1;

  -- raíz nueva
  select id into v_raiz from categorias
   where parent_id is null and btrim(nombre) ~* '^electrov.lvulas$' limit 1;
  if v_raiz is null then
    insert into categorias (nombre, parent_id, orden) values ('Electroválvulas', null, 0) returning id into v_raiz;
  end if;

  if v_c5 is null and v_c3 is null then
    raise notice 'No hay raíces CETOP sueltas: ya estaba unificado';
  end if;

  if v_c5 is not null then
    -- accesorios: hijo de CETOP 5 cuyo nombre empieza con "Accesorios"
    select id into v_acc from categorias
     where parent_id = v_c5 and btrim(nombre) ilike 'accesorios%' limit 1;
    if v_acc is not null then
      update categorias set nombre = 'Accesorios para electroválvulas', parent_id = v_raiz, orden = 3 where id = v_acc;
    end if;
    update categorias set nombre = 'CETOP 5', parent_id = v_raiz, orden = 2 where id = v_c5;
  end if;

  if v_c3 is not null then
    update categorias set nombre = 'CETOP 3', parent_id = v_raiz, orden = 1 where id = v_c3;
  end if;

  -- grupo de descuento CETOP: la raíz nueva cubre todo el árbol
  select id into v_grupo from grupos_descuento where nombre ilike '%CETOP%' limit 1;
  if v_grupo is not null then
    insert into grupo_categorias (grupo_id, categoria_id) values (v_grupo, v_raiz) on conflict do nothing;
  end if;

  -- color de la hoja "Lista Hydrom para imprimir" (verde CETOP) para todo el árbol
  update categorias set color = '#9bbb59'
   where id = v_raiz or parent_id = v_raiz
      or parent_id in (select id from categorias where parent_id = v_raiz);
end $$;

-- Verificación: árbol de electroválvulas con productos y grupos
select coalesce(p.nombre || ' / ', '') || c.nombre as categoria, c.orden, c.color,
       (select count(*) from productos x where x.categoria_id = c.id) as productos,
       (select string_agg(g.nombre, ', ') from grupo_categorias gc
          join grupos_descuento g on g.id = gc.grupo_id where gc.categoria_id = c.id) as grupos
from categorias c left join categorias p on p.id = c.parent_id
where c.nombre ~* 'electrov.lvulas|cetop' or p.nombre ~* 'electrov.lvulas|cetop'
order by 1;
