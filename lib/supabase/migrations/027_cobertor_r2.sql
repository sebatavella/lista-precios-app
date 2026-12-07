-- Crea la subcategoría "Cobertor para manguera R2" (dentro de Mangueras hidráulicas)
-- y mueve ahí los productos 8.192.xxx. Se puede correr más de una vez.

do $$
declare v_m uuid; v_dest uuid; v_color text;
begin
  select id, color into v_m, v_color from categorias
   where parent_id is null and btrim(nombre) ilike 'mangueras hidr_ulicas' limit 1;
  if v_m is null then raise exception 'No encontré Mangueras hidráulicas'; end if;

  select id into v_dest from categorias where parent_id = v_m and nombre = 'Cobertor para manguera R2' limit 1;
  if v_dest is null then
    insert into categorias (nombre, parent_id, color)
      values ('Cobertor para manguera R2', v_m, v_color)
      returning id into v_dest;
  end if;

  update productos set categoria_id = v_dest
   where sku like '8.192.%' and categoria_id is distinct from v_dest;
end $$;

select c.nombre as subcategoria, count(p.id) as productos
from categorias c join categorias par on par.id = c.parent_id
left join productos p on p.categoria_id = c.id
where par.nombre ilike 'mangueras hidr_ulicas' and c.nombre ilike 'cobertor%'
group by 1 order by 1;
