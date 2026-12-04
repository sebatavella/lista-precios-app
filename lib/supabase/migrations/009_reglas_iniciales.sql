-- Reglas de descuento por cantidad (PDF "Descuentos por cantidad programados", vigencia 10/09/2024)
-- Ejecutar DESPUÉS de 008. Se puede correr más de una vez: los grupos que ya existen se omiten.
-- Si alguna categoría no se encuentra, aparece un aviso (NOTICE) en la pestaña "Messages":
-- se agrega después desde Admin -> Reglas de descuento.
-- Origen: Nacional = productos en pesos, Importado = productos en dólares, Indistinto = ambos.

create or replace function pg_temp.cat(p text) returns uuid language sql as $$
  select case
    when nullif(split_part(p, '/', 2), '') is null then
      (select id from categorias where parent_id is null and lower(btrim(nombre)) = lower(btrim(split_part(p, '/', 1))) limit 1)
    else
      (select c.id from categorias c join categorias r on r.id = c.parent_id and r.parent_id is null
        where lower(btrim(r.nombre)) = lower(btrim(split_part(p, '/', 1)))
          and lower(btrim(c.nombre)) = lower(btrim(split_part(p, '/', 2))) limit 1)
  end;
$$;

create or replace function pg_temp.crear_grupo(p_nombre text, p_cats text[], p_tiers jsonb) returns void language plpgsql as $$
declare g uuid; c text; cid uuid; t jsonb;
begin
  if exists (select 1 from grupos_descuento where nombre = p_nombre) then
    raise notice 'Grupo "%" ya existe, se omite', p_nombre; return;
  end if;
  insert into grupos_descuento (nombre) values (p_nombre) returning id into g;
  foreach c in array p_cats loop
    cid := pg_temp.cat(c);
    if cid is null then raise notice 'Grupo "%": no encontré la categoría "%"', p_nombre, c;
    else insert into grupo_categorias (grupo_id, categoria_id) values (g, cid) on conflict do nothing; end if;
  end loop;
  for t in select * from jsonb_array_elements(p_tiers) loop
    insert into reglas_descuento (nombre, grupo_id, origen, cantidad_minima, descuento_pct, activo)
    values (p_nombre || ' · ' || (t->>'o') || ' ' || (t->>'c') || '+', g, t->>'o', (t->>'c')::numeric, (t->>'d')::numeric, true);
  end loop;
end $$;

select pg_temp.crear_grupo('Válvulas auxiliares', array['Válvulas auxiliares'],
  '[{"o":"Nacional","c":15,"d":10},{"o":"Nacional","c":40,"d":15},{"o":"Importado","c":15,"d":15},{"o":"Importado","c":40,"d":20}]');

select pg_temp.crear_grupo('Válvulas de comando monoblock', array['Válvulas de comando monoblock'],
  '[{"o":"Nacional","c":5,"d":10},{"o":"Nacional","c":10,"d":15},{"o":"Importado","c":8,"d":15},{"o":"Importado","c":15,"d":20}]');

select pg_temp.crear_grupo('Válvulas de comando modulares',
  array['Válvulas de comando modulares eléctricas VCE 40','Válvulas de comando modulares VCM 60','Válvulas de comando modulares VCM 100'],
  '[{"o":"Nacional","c":5,"d":10},{"o":"Nacional","c":10,"d":15},{"o":"Importado","c":8,"d":15},{"o":"Importado","c":15,"d":20}]');

select pg_temp.crear_grupo('Válvulas CETOP', array['Electroválvulas CETOP','Electroválvulas CETOP 3'],
  '[{"o":"Importado","c":5,"d":15},{"o":"Importado","c":15,"d":20}]');

select pg_temp.crear_grupo('Bombas manuales', array['Bombas hidráulicas manuales de alta presión'],
  '[{"o":"Nacional","c":5,"d":10},{"o":"Nacional","c":15,"d":15}]');

-- Incluye bombas tándem, motores a engranaje y bombas batea/volcador
select pg_temp.crear_grupo('Bombas a engranaje',
  array['Bombas hidráulicas a engranaje Grupo 0','Bombas hidráulicas a engranaje Grupo 1 Serie A','Bombas hidráulicas a engranaje Grupo 1 Serie B',
        'Bombas hidráulicas a engranaje Grupo 2 Serie B y Serie C','Bombas hidráulicas para camión volcador y alta presión',
        'Elementos para camiones volcador y bateas'],
  '[{"o":"Nacional","c":10,"d":10},{"o":"Nacional","c":25,"d":15},{"o":"Importado","c":10,"d":15},{"o":"Importado","c":25,"d":20}]');

-- Los kits cuentan aparte entre sí (y también suman en el grupo de bombas; se aplica el mayor escalón)
select pg_temp.crear_grupo('Kits de reparación de bombas a engranaje',
  array['Bombas hidráulicas a engranaje Grupo 1 Serie A/Kits de reparación','Bombas hidráulicas a engranaje Grupo 1 Serie B/Kits de reparación',
        'Bombas hidráulicas a engranaje Grupo 2 Serie B y Serie C/Kits de reparación'],
  '[{"o":"Indistinto","c":10,"d":10},{"o":"Indistinto","c":25,"d":15}]');

select pg_temp.crear_grupo('Multiplicadores', array['Multiplicadores de Velocidad'],
  '[{"o":"Nacional","c":2,"d":10},{"o":"Nacional","c":5,"d":15}]');

select pg_temp.crear_grupo('Cilindros',
  array['Cilindros hidráulicos/Cilindros agrícolas standard','Cilindros hidráulicos/Cilindros de dirección para tractor','Cilindros hidráulicos/Cilindros para camión'],
  '[{"o":"Nacional","c":5,"d":10},{"o":"Nacional","c":15,"d":15}]');

select pg_temp.crear_grupo('Caño de acero sin costura', array['Cilindros hidráulicos/Caños de acero sin costura alta presión'],
  '[{"o":"Indistinto","c":2,"d":10},{"o":"Indistinto","c":5,"d":15}]');

select pg_temp.crear_grupo('Tubos y barras',
  array['Cilindros hidráulicos/Tubos de acero sin costura norma DIN bruñidos','Cilindros hidráulicos/Barras de acero SAE 1045 rectificadas, cromadas y pulidas'],
  '[{"o":"Indistinto","c":1,"d":20},{"o":"Indistinto","c":3,"d":25},{"o":"Indistinto","c":5,"d":35}]');

-- Solo piezas incluidas en la lista de precios (las especiales se cotizan por separado)
select pg_temp.crear_grupo('Piezas de cilindros',
  array['Cilindros hidráulicos/Pistones para cilindros hidráulicos','Cilindros hidráulicos/Guías para cilindros hidráulicos','Cilindros hidráulicos/Tuercas para vástagos',
        'Cilindros hidráulicos/Juego de sellos para cilindros hidráulicos','Cilindros hidráulicos/Tapas Roscadas','Cilindros hidráulicos/Tapas traseras para cilindros',
        'Cilindros hidráulicos/Otros componentes de cilindros hidráulicos','Cilindros hidráulicos/Empaquetaduras para cilindros hidráulicos'],
  '[{"o":"Indistinto","c":10,"d":15},{"o":"Indistinto","c":25,"d":20}]');

-- Se listan las subcategorías para dejar afuera "Contadores de partículas" (equipos de medición)
select pg_temp.crear_grupo('Filtros hidráulicos',
  array['Filtros hidráulicos/Filtros de aire','Filtros hidráulicos/Filtros de presión','Filtros hidráulicos/Filtros de retorno',
        'Filtros hidráulicos/Filtros de succión - retorno','Filtros hidráulicos/Filtros de succión lateral tanque',
        'Filtros hidráulicos/Filtros de succión malla metálica','Filtros hidráulicos/Filtros de succión spin on',
        'Filtros hidráulicos/Filtros magneto-mecánicos','Filtros hidráulicos/Filtros varios','Filtros hidráulicos de succión'],
  '[{"o":"Indistinto","c":10,"d":15},{"o":"Indistinto","c":25,"d":20}]');

select pg_temp.crear_grupo('Accesorios hidráulicos', array['Accesorios hidráulicos'],
  '[{"o":"Nacional","c":10,"d":10},{"o":"Nacional","c":30,"d":15},{"o":"Importado","c":10,"d":15},{"o":"Importado","c":30,"d":20}]');

select pg_temp.crear_grupo('Direcciones hidráulicas', array['Direcciones hidráulicas hidrostáticas'],
  '[{"o":"Importado","c":8,"d":15},{"o":"Importado","c":20,"d":20}]');

select pg_temp.crear_grupo('Motores hidráulicos orbitales', array['Motores hidráulicos orbitales'],
  '[{"o":"Indistinto","c":8,"d":15},{"o":"Indistinto","c":20,"d":20}]');

-- Innotec va aparte de estas reglas
select pg_temp.crear_grupo('Minicentrales hidráulicas', array['Minicentrales hidráulicas'],
  '[{"o":"Indistinto","c":5,"d":15},{"o":"Indistinto","c":10,"d":20}]');

select pg_temp.crear_grupo('Mangueras hidráulicas (rollos)', array['Mangueras hidráulicas'],
  '[{"o":"Indistinto","c":1,"d":15},{"o":"Indistinto","c":4,"d":25},{"o":"Indistinto","c":10,"d":35}]');

-- Verificación: grupos, categorías encontradas y escalones
-- select g.nombre, count(distinct gc.categoria_id) cats, count(distinct r.id) escalones
-- from grupos_descuento g left join grupo_categorias gc on gc.grupo_id=g.id left join reglas_descuento r on r.grupo_id=g.id group by 1 order by 1;
