-- Unifica subcategorías duplicadas de VCD 80.
--   "VCD 80"          -> "VCD 80 S2"
--   "VCD 80 Serie 3"  -> "VCD 80 S3"
-- Mueve productos y subcategorías, saca la categoría vieja de los grupos de
-- descuento y la borra. Si alguna no existe (o ya se unificó) la saltea.
-- Se puede correr más de una vez.

create or replace function pg_temp.unir_categoria(p_origen text, p_destino text)
returns text language plpgsql as $$
declare
  o record; d record; n int;
begin
  for o in select * from categorias where lower(trim(nombre)) = lower(trim(p_origen)) loop
    -- destino: mismo padre que el origen (o, si no hay, cualquiera con ese nombre)
    select * into d from categorias
      where lower(trim(nombre)) = lower(trim(p_destino))
        and parent_id is not distinct from o.parent_id
        and id <> o.id
      limit 1;
    if not found then
      select * into d from categorias
        where lower(trim(nombre)) = lower(trim(p_destino)) and id <> o.id limit 1;
    end if;
    if not found then
      return 'No existe destino "' || p_destino || '" para ' || p_origen;
    end if;

    update productos  set categoria_id = d.id where categoria_id = o.id;
    get diagnostics n = row_count;
    update categorias set parent_id    = d.id where parent_id    = o.id;

    -- si el destino quedó sin foto/color/configurador, hereda los del origen
    update categorias set
      imagen_url   = coalesce(imagen_url, o.imagen_url),
      color        = coalesce(color, o.color),
      configurador = coalesce(configurador, o.configurador)
    where id = d.id;

    -- los grupos de descuento que apuntaban a la vieja pasan a la nueva
    insert into grupo_categorias (grupo_id, categoria_id)
      select grupo_id, d.id from grupo_categorias where categoria_id = o.id
      on conflict do nothing;
    delete from grupo_categorias where categoria_id = o.id;
    delete from categorias where id = o.id;
    return 'OK ' || p_origen || ' -> ' || p_destino || ' (' || n || ' productos)';
  end loop;
  return 'No existe origen "' || p_origen || '" (ya unificada)';
end $$;

select pg_temp.unir_categoria('VCD 80', 'VCD 80 S2')        as resultado
union all
select pg_temp.unir_categoria('VCD 80 Serie 3', 'VCD 80 S3');

-- Verificación
select c.nombre, p.nombre as padre,
       (select count(*) from productos x where x.categoria_id = c.id) as productos
from categorias c left join categorias p on p.id = c.parent_id
where c.nombre ilike 'VCD 80%'
order by c.nombre;
