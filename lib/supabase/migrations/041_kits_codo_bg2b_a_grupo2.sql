-- Los juegos de codos BG2B / BG2BE estaban en "Codos y bridas bomba Grupo 1 A": se pasan a
-- "Codos y bridas bomba Grupo 2". Si tenían la foto genérica de la categoría vieja, toman la de la nueva.
-- Se puede correr más de una vez.
do $$
declare
  v_dest uuid;
  v_foto text;
  v_n int;
begin
  select c.id, c.imagen_url into v_dest, v_foto
    from categorias c where c.nombre = 'Codos y bridas bomba Grupo 2' order by c.id limit 1;
  if v_dest is null then
    raise exception 'No existe la categoría "Codos y bridas bomba Grupo 2"';
  end if;

  update productos
     set categoria_id = v_dest,
         imagen_url = case when imagen_generica and v_foto is not null and v_foto <> '' then v_foto else imagen_url end
   where sku in ('0.001.001.003','0.001.001.004','0.001.001.906','0.001.001.907','0.001.001.908')
     and categoria_id is distinct from v_dest;
  get diagnostics v_n = row_count;
  raise notice 'Productos movidos: %', v_n;
end $$;

-- Control: los 5 juegos de codos BG2B deben figurar en "Codos y bridas bomba Grupo 2"
select p.sku, p.nombre, c.nombre as categoria
  from productos p join categorias c on c.id = p.categoria_id
 where p.sku in ('0.001.001.003','0.001.001.004','0.001.001.906','0.001.001.907','0.001.001.908')
 order by p.sku;
