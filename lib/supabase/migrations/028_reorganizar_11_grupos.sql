-- Reorganización del árbol de categorías en 11 grupos principales.
-- No toca productos: solo cambia padres y nombres de categorías (y fusiona duplicados).
-- Si un grupo de descuento estaba vinculado a una categoría, sigue aplicando a todo lo que
-- queda adentro. Se puede correr más de una vez.
--
-- Orden de trabajo: 1) correr esta migración  2) importar el Excel *_reorg.xlsx

create or replace function pg_temp.buscar(p_parent uuid, p_nombre text) returns uuid
language sql as $$
  select id from categorias
   where parent_id is not distinct from p_parent
     and lower(btrim(nombre)) = lower(btrim(p_nombre))
   order by orden, nombre limit 1
$$;

create or replace function pg_temp.asegurar(p_parent uuid, p_nombre text, p_color_de uuid default null) returns uuid
language plpgsql as $$
declare v uuid; v_color text;
begin
  v := pg_temp.buscar(p_parent, p_nombre);
  if v is null then
    if p_color_de is not null then select color into v_color from categorias where id = p_color_de; end if;
    insert into categorias (nombre, parent_id, color) values (p_nombre, p_parent, v_color) returning id into v;
  end if;
  return v;
end $$;

-- Mueve p_src bajo p_dest_parent con el nombre p_nombre. Si ya existe una categoría hermana
-- con ese nombre, fusiona (productos, hijos y vínculos de descuento) y borra la origen.
create or replace function pg_temp.mover(p_src uuid, p_dest_parent uuid, p_nombre text) returns uuid
language plpgsql as $$
declare v_old_parent uuid; v_t uuid; c record;
begin
  if p_src is null then return null; end if;
  select parent_id into v_old_parent from categorias where id = p_src;
  v_t := pg_temp.buscar(p_dest_parent, p_nombre);
  if v_t is not null and v_t <> p_src then
    for c in select id, nombre from categorias where parent_id = p_src loop
      perform pg_temp.mover(c.id, v_t, c.nombre);
    end loop;
    update productos set categoria_id = v_t where categoria_id = p_src;
    insert into grupo_categorias (grupo_id, categoria_id)
      select g.grupo_id, v_t from grupo_categorias g
       where g.categoria_id = p_src
         and not exists (select 1 from grupo_categorias x where x.grupo_id = g.grupo_id and x.categoria_id = v_t);
    if v_old_parent is not null then
      insert into grupo_categorias (grupo_id, categoria_id)
        select g.grupo_id, v_t from grupo_categorias g
         where g.categoria_id = v_old_parent
           and not exists (select 1 from grupo_categorias x where x.grupo_id = g.grupo_id and x.categoria_id = v_t);
    end if;
    delete from grupo_categorias where categoria_id = p_src;
    delete from categorias where id = p_src;
    return v_t;
  end if;
  -- mover simple: conservar descuentos que venían heredados del padre anterior
  if v_old_parent is not null and v_old_parent is distinct from p_dest_parent then
    insert into grupo_categorias (grupo_id, categoria_id)
      select g.grupo_id, p_src from grupo_categorias g
       where g.categoria_id = v_old_parent
         and not exists (select 1 from grupo_categorias x where x.grupo_id = g.grupo_id and x.categoria_id = p_src);
  end if;
  update categorias set parent_id = p_dest_parent, nombre = p_nombre where id = p_src;
  return p_src;
end $$;

do $$
declare
  t_val uuid; t_vc uuid; t_bom uuid; t_eng uuid; t_tx uuid; t_lin uuid; t_cil uuid;
  t_acc uuid; t_mg uuid; t_mgs uuid; t_cob uuid; t_mot uuid; t_g3 uuid; x uuid; c record;
begin
  -- ===== 1) VÁLVULAS =====
  t_val := pg_temp.asegurar(null, 'Válvulas', pg_temp.buscar(null, 'Válvulas auxiliares'));
  t_vc  := pg_temp.asegurar(t_val, 'Válvulas de comando', pg_temp.buscar(null, 'Válvulas de comando monoblock'));
  perform pg_temp.mover(pg_temp.buscar(null, 'Válvulas auxiliares'), t_val, 'Válvulas auxiliares');
  perform pg_temp.mover(pg_temp.buscar(null, 'Válvulas de comando monoblock'), t_vc, 'Monoblock');
  perform pg_temp.mover(pg_temp.buscar(null, 'Válvulas de comando modulares'), t_vc, 'Modulares');
  x := pg_temp.mover(pg_temp.buscar(null, 'Electroválvulas'), t_vc, 'Electroválvulas');
  -- Equipos a control remoto (hoy en Accesorios) -> dentro de Electroválvulas
  t_acc := coalesce(pg_temp.buscar(null, 'Accesorios hidráulicos'), pg_temp.buscar(null, 'Elementos para centrales'));
  for c in select id from categorias where parent_id = t_acc and nombre ilike 'Equipos a control remoto%' loop
    perform pg_temp.mover(c.id, pg_temp.buscar(t_vc, 'Electroválvulas'), 'Equipos a control remoto - mandos a distancia');
  end loop;

  -- ===== 2) BOMBAS =====
  t_bom := pg_temp.asegurar(null, 'Bombas', pg_temp.buscar(null, 'Bombas hidráulicas a engranaje Grupo 1 Serie A'));
  t_eng := pg_temp.asegurar(t_bom, 'A engranaje', pg_temp.buscar(null, 'Bombas hidráulicas a engranaje Grupo 1 Serie A'));
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas hidráulicas a engranaje Grupo 0'), t_eng, 'Grupo 0');
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas hidráulicas a engranaje Grupo 1 Serie A'), t_eng, 'Grupo 1 Serie A');
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas hidráulicas a engranaje Grupo 1 Serie B'), t_eng, 'Grupo 1 Serie B');
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas hidráulicas a engranaje Grupo 2 Serie B y Serie C'), t_eng, 'Grupo 2 Serie B y Serie C');
  t_g3 := pg_temp.mover(pg_temp.buscar(null, 'Bombas Grupo 3 tipo Commercial'), t_eng, 'Grupo 3 tipo Commercial');
  -- Grupo 3: la subcategoría interna repetida se funde en el propio Grupo 3
  for c in select id from categorias where parent_id = t_g3 and nombre ilike 'Bombas Grupo 3 tipo Commercial' loop
    update productos set categoria_id = t_g3 where categoria_id = c.id;
    delete from grupo_categorias where categoria_id = c.id;
    delete from categorias where id = c.id;
  end loop;
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas a pistones'), t_bom, 'A pistones');
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas y motores a paleta'), t_bom, 'A paletas y sus motores');
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas hidráulicas manuales de alta presión'), t_bom, 'Manuales de alta presión');
  perform pg_temp.mover(pg_temp.buscar(null, 'Bombas hidráulicas para camión volcador y alta presión'), t_bom, 'Para camión volcador y alta presión');

  -- ===== 3) TRANSMISIÓN DE POTENCIA =====
  t_tx  := pg_temp.asegurar(null, 'Transmisión de potencia');
  t_lin := pg_temp.asegurar(t_tx, 'Linternas y acoples', t_tx);
  for c in select id, nombre from categorias
            where parent_id = t_tx and id <> t_lin
              and nombre not in ('Multiplicadores de velocidad', 'Tomas de fuerza') loop
    perform pg_temp.mover(c.id, t_lin, c.nombre);
  end loop;
  -- duplicados de Accesorios que pertenecen a Transmisión
  for c in select id, nombre from categorias
            where parent_id = t_acc
              and nombre in ('Acoples tipo ADA','Engranajes y accesorios','Manguitos estriados',
                             'Kits linterna + acople bomba-motor','Acoples tipo estrella bomba-motor') loop
    perform pg_temp.mover(c.id, t_lin, c.nombre);
  end loop;
  for c in select id from categorias where parent_id = t_acc and nombre = 'Linternas para centrales hidráulicas' loop
    perform pg_temp.mover(c.id, t_lin, 'Linternas');
  end loop;
  perform pg_temp.mover(pg_temp.buscar(null, 'Multiplicadores de velocidad'), t_tx, 'Multiplicadores de velocidad');
  perform pg_temp.mover(pg_temp.buscar(null, 'Tomas de fuerza para camión'), t_tx, 'Tomas de fuerza');

  -- ===== 4) MANGUERAS Y ACCESORIOS =====
  t_mg := pg_temp.buscar(null, 'Mangueras y accesorios');
  if t_mg is null then
    t_mg := pg_temp.buscar(null, 'Mangueras hidráulicas');
    if t_mg is null then raise exception 'No encontré Mangueras hidráulicas'; end if;
    update categorias set nombre = 'Mangueras y accesorios' where id = t_mg;
  end if;
  t_mgs := pg_temp.asegurar(t_mg, 'Mangueras', t_mg);
  t_cob := pg_temp.asegurar(t_mg, 'Cobertores', t_mg);
  for c in select id, nombre from categorias where parent_id = t_mg and id not in (t_mgs, t_cob) loop
    if c.nombre ilike 'Cobertor%' then
      perform pg_temp.mover(c.id, t_cob, c.nombre);
    elsif c.nombre not in ('Terminales','Soportes de cañería','Acoples rápidos') then
      perform pg_temp.mover(c.id, t_mgs, c.nombre);
    end if;
  end loop;
  for c in select id from categorias where parent_id = t_acc and nombre = 'Soporte para cañerías hidráulicas' loop
    perform pg_temp.mover(c.id, t_mg, 'Soportes de cañería');
  end loop;
  for c in select id from categorias where parent_id = t_acc and nombre = 'Acoples rápidos' loop
    perform pg_temp.mover(c.id, t_mg, 'Acoples rápidos');
  end loop;

  -- ===== 5) ELEMENTOS PARA CENTRALES (ex Accesorios hidráulicos) =====
  if pg_temp.buscar(null, 'Elementos para centrales') is null and t_acc is not null then
    update categorias set nombre = 'Elementos para centrales' where id = t_acc;
  end if;

  -- ===== 6) DIRECCIONES / MINICENTRALES / VOLCADOR =====
  x := pg_temp.buscar(null, 'Direcciones hidráulicas hidrostáticas');
  if x is not null and pg_temp.buscar(null, 'Direcciones hidrostáticas') is null then
    update categorias set nombre = 'Direcciones hidrostáticas' where id = x;
  end if;
  x := pg_temp.buscar(null, 'Minicentrales hidráulicas');
  if x is not null and pg_temp.buscar(null, 'Minicentrales') is null then
    update categorias set nombre = 'Minicentrales' where id = x;
  end if;
  x := pg_temp.buscar(null, 'Elementos para camiones volcador y bateas');
  if x is not null and pg_temp.buscar(null, 'Camiones volcador y bateas') is null then
    update categorias set nombre = 'Camiones volcador y bateas' where id = x;
  end if;

  -- ===== 7) MOTORES HIDRÁULICOS =====
  t_mot := pg_temp.asegurar(null, 'Motores hidráulicos', pg_temp.buscar(null, 'Motores hidráulicos orbitales'));
  perform pg_temp.mover(pg_temp.buscar(null, 'Motores hidráulicos orbitales'), t_mot, 'Orbitales');
  perform pg_temp.mover(pg_temp.buscar(null, 'Motores hidráulicos a pistones'), t_mot, 'A pistones');

  -- ===== 8) ORDEN =====
  update categorias set orden = v.o from (values
    ('Válvulas',1),('Bombas',2),('Transmisión de potencia',3),('Cilindros hidráulicos',4),
    ('Filtros hidráulicos',5),('Elementos para centrales',6),('Mangueras y accesorios',7),
    ('Direcciones hidrostáticas',8),('Motores hidráulicos',9),('Minicentrales',10),
    ('Camiones volcador y bateas',11)) as v(n,o)
   where categorias.parent_id is null and categorias.nombre = v.n;
  update categorias set orden = v.o from (values
    ('Válvulas auxiliares',1),('Válvulas de comando',2),
    ('A engranaje',1),('A pistones',2),('A paletas y sus motores',3),('Manuales de alta presión',4),('Para camión volcador y alta presión',5),
    ('Multiplicadores de velocidad',1),('Linternas y acoples',2),('Tomas de fuerza',3),
    ('Mangueras',1),('Cobertores',2),('Terminales',3),('Soportes de cañería',4),('Acoples rápidos',5),
    ('Orbitales',1)) as v(n,o)
   where categorias.parent_id in (t_val, t_bom, t_tx, t_mg, t_mot) and categorias.nombre = v.n;
  update categorias set orden = v.o from (values ('Monoblock',1),('Modulares',2),('Electroválvulas',3)) as v(n,o)
   where categorias.parent_id = t_vc and categorias.nombre = v.n;
  update categorias set orden = v.o from (values ('Grupo 0',1),('Grupo 1 Serie A',2),('Grupo 1 Serie B',3),('Grupo 2 Serie B y Serie C',4),('Grupo 3 tipo Commercial',5)) as v(n,o)
   where categorias.parent_id = t_eng and categorias.nombre = v.n;
end $$;

-- ===== Verificación: árbol completo (los grupos principales son los de nivel 1; deberían ser 11) =====
with recursive arbol as (
  select id, nombre, parent_id, orden, 1 as nivel,
         lpad(orden::text, 3, '0') || nombre as ord, nombre::text as camino
  from categorias where parent_id is null
  union all
  select c.id, c.nombre, c.parent_id, c.orden, a.nivel + 1,
         a.ord || '/' || lpad(c.orden::text, 3, '0') || c.nombre, a.camino || ' > ' || c.nombre
  from categorias c join arbol a on c.parent_id = a.id
)
select repeat('   ', a.nivel - 1) || a.nombre as categoria,
       (select count(*) from productos p where p.categoria_id = a.id) as productos_directos,
       case when not exists (select 1 from productos p where p.categoria_id = a.id)
             and not exists (select 1 from categorias h where h.parent_id = a.id)
            then 'VACÍA' else '' end as estado
from arbol a order by a.ord;
