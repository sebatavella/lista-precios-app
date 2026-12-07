-- Minicentrales: dividir en 4 subcategorías
--   Con motor de corriente continua / Con motor trifásico / Sin motor / Accesorios y repuestos
-- y borrar las subcategorías viejas que queden vacías. Se puede correr más de una vez.

do $$
declare v_mc uuid; v_dest uuid; v_old record; v_color text; v_ord int := 0;
begin
  select id, color into v_mc, v_color from categorias
   where parent_id is null and btrim(nombre) ilike 'minicentrales hidr_ulicas' limit 1;
  if v_mc is null then raise exception 'No encontré Minicentrales hidráulicas'; end if;

  -- Con motor de corriente continua
  select id into v_dest from categorias where parent_id = v_mc and nombre = 'Con motor de corriente continua' limit 1;
  if v_dest is null then
    insert into categorias (nombre, parent_id, color) values ('Con motor de corriente continua', v_mc, v_color) returning id into v_dest;
  end if;
  update productos set categoria_id = v_dest
   where sku in ('4.104.800.024', '4.202.760.000', '4.105.604.124', '4.104.808.012', '4.111.241.000', '4.111.247.600', '4.111.347.600', '4.111.361.000', '4.111.361.600', '4.111.367.000', '4.111.367.001', '4.112.243.000', '4.112.361.000', '4.112.420.700', '4.112.420.702', '4.112.440.004', '4.112.460.100', '4.112.460.605', '4.112.460.700', '4.112.463.000', '4.112.467.000', '4.112.468.000', '4.112.468.200', '4.112.468.703', '4.112.470.700', '4.112.560.100', '4.112.650.700', '4.112.663.000', '4.113.430.610', '4.144.404.024', '4.144.408.024', '4.144.708.024', '4.144.809.024', '4.145.643.024', '4.145.643.124', '4.145.705.024', '4.145.805.013', '4.145.805.024', '4.155.805.024', '4.181.111.002', '4.181.211.002', '4.303.120.506', '4.611.362.000', '4.972.420.800')
     and categoria_id is distinct from v_dest;

  -- Con motor trifásico
  select id into v_dest from categorias where parent_id = v_mc and nombre = 'Con motor trifásico' limit 1;
  if v_dest is null then
    insert into categorias (nombre, parent_id, color) values ('Con motor trifásico', v_mc, v_color) returning id into v_dest;
  end if;
  update productos set categoria_id = v_dest
   where sku in ('4.105.439.024', '4.105.739.024', '4.113.024.000', '4.113.028.000', '4.113.068.000', '4.113.255.000', '4.113.278.000', '4.113.468.000', '4.113.468.305', '4.113.469.000', '4.113.478.000', '4.113.478.001', '4.114.478.000', '4.144.833.024', '4.144.933.024', '4.163.239.000', '4.163.253.000', '4.163.258.000', '4.163.259.000', '4.163.262.009', '4.163.459.000', '4.163.463.000', '4.163.473.000', '4.193.043.800', '4.345.729.024', '4.445.933.024', '4.513.446.600', '4.545.417.024', '4.663.262.000', '4.984.040.000')
     and categoria_id is distinct from v_dest;

  -- Sin motor
  select id into v_dest from categorias where parent_id = v_mc and nombre = 'Sin motor' limit 1;
  if v_dest is null then
    insert into categorias (nombre, parent_id, color) values ('Sin motor', v_mc, v_color) returning id into v_dest;
  end if;
  update productos set categoria_id = v_dest
   where sku in ('4.100.460.000', '4.110.253.000', '4.110.255.000', '4.110.259.000', '4.110.263.002', '4.110.463.000', '4.110.468.000', '4.110.473.000', '4.110.478.000', '4.134.800.124', '4.144.700.022', '4.145.700.022', '4.145.700.024', '4.145.800.024', '4.145.900.024', '4.146.700.024', '4.146.800.024', '4.180.052.004', '4.324.800.124')
     and categoria_id is distinct from v_dest;

  -- Accesorios y repuestos
  select id into v_dest from categorias where parent_id = v_mc and nombre = 'Accesorios y repuestos' limit 1;
  if v_dest is null then
    insert into categorias (nombre, parent_id, color) values ('Accesorios y repuestos', v_mc, v_color) returning id into v_dest;
  end if;
  update productos set categoria_id = v_dest
   where sku in ('0.991.000.000', '0.991.000.006', '0.991.000.016', '0.991.001.001', '0.991.001.002', '0.991.001.003', '0.991.001.008', '0.991.001.011', '0.991.301.002', '0.991.301.003', '0.991.301.013', '0.992.100.000', '0.996.101.008', '0.996.101.010', '0.996.101.012', '0.996.101.014', '0.996.102.015', '0.996.202.008', '0.996.202.011', '0.996.203.005', '0.996.203.008', '0.996.203.010', '14.340.260.025', '14.340.260.040', '14.340.270.026', '14.340.280.030', '14.500.006.000', '14.500.006.001', '4.001.200.006', '4.003.300.003', '4.003.300.005', '4.004.200.000', '4.005.012.104', '4.005.012.105', '4.005.024.022', '4.005.024.105', '4.005.024.106', '4.005.024.205', '4.005.380.329', '4.005.380.331', '4.005.380.333', '4.005.380.334', '4.005.380.335', '4.006.111.602', '4.006.111.611', '4.006.111.615', '4.006.112.546', '4.006.113.440', '4.006.114.270', '4.006.223.450', '4.006.224.330', '4.006.226.513', '4.007.100.001', '4.008.021.000', '4.100.000.001', '4.100.020.001', '4.991.018.027', '4.991.018.036', '4.991.018.039', '4.991.018.045', '4.991.018.048', '4.991.237.042', '4.991.241.062', '4.992.001.000', '4.995.012.020', '4.995.024.022', '4.995.024.030', '4.996.111.012', '4.996.111.014', '4.996.112.015', '4.996.122.008', '4.996.122.011', '8.490.001.031', '8.490.001.032', '8.490.001.033', '9.131.012.002', '9.131.012.003', '9.131.012.004', '9.131.012.031', '9.303.101.012', '9.303.101.014', '9.303.101.038', '9.312.000.039', '9.312.000.040', '9.312.000.043')
     and categoria_id is distinct from v_dest;

  -- bomba manual: pasa a Bombas manuales de alta presión
  select c.id into v_dest from categorias c join categorias par on par.id = c.parent_id
   where par.parent_id is null and par.nombre ilike 'bombas hidr_ulicas manuales de alta presi_n'
     and c.nombre = 'Bombas hidráulicas manuales (sin depósito)' limit 1;
  if v_dest is not null then
    update productos set categoria_id = v_dest where sku = '7.800.100.210';
  end if;

  -- borrar subcategorías viejas vacías
  for v_old in
    select id from categorias
     where parent_id = v_mc
       and nombre not in ('Con motor de corriente continua','Con motor trifásico','Sin motor','Accesorios y repuestos')
  loop
    if not exists (select 1 from productos where categoria_id = v_old.id)
       and not exists (select 1 from categorias where parent_id = v_old.id) then
      delete from grupo_categorias where categoria_id = v_old.id;
      delete from categorias where id = v_old.id;
    end if;
  end loop;
end $$;

-- Verificación
select c.nombre as subcategoria, count(p.id) as productos
from categorias c
join categorias par on par.id = c.parent_id
left join productos p on p.categoria_id = c.id
where par.nombre ilike 'minicentrales hidr_ulicas'
group by 1 order by 1;
