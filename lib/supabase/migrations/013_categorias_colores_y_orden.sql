-- Arreglos de categorías (Admin -> Categorías) y colores según "Lista Hydrom para imprimir".
-- Ejecutar en Supabase -> SQL Editor. Se puede correr más de una vez.

-- 1) Nombre correcto de la línea Oleoflex Grupo 1 AE
update categorias set nombre = 'Línea Oleoflex Grupo 1AE'
where nombre in ('Línea Oleoflex Grupo 1 A (2)', 'Línea Oleoflex Grupo 1 A');

-- 2) Multiplicadores de velocidad: se crea la categoría y se suma al grupo de descuento
insert into categorias (nombre, parent_id, orden)
select 'Multiplicadores de velocidad', null, 0
where not exists (select 1 from categorias where parent_id is null and lower(btrim(nombre)) = 'multiplicadores de velocidad');

insert into categorias (nombre, parent_id, orden)
select h.nombre, r.id, 0
from categorias r,
     (values ('Multiplicadores de velocidad (MV 3:1)'), ('Repuestos de multiplicadores de velocidad')) as h(nombre)
where r.parent_id is null and lower(btrim(r.nombre)) = 'multiplicadores de velocidad'
  and not exists (select 1 from categorias x where x.parent_id = r.id and x.nombre = h.nombre);

insert into grupo_categorias (grupo_id, categoria_id)
select g.id, c.id
from grupos_descuento g, categorias c
where g.nombre = 'Multiplicadores' and c.parent_id is null and lower(btrim(c.nombre)) = 'multiplicadores de velocidad'
on conflict do nothing;

-- 3) Filtros: se unifica la raíz vieja "Filtros hidráulicos de succión" dentro de "Filtros hidráulicos"
do $$
declare
  v_vieja uuid; v_nueva uuid; v_mag uuid;
begin
  select id into v_vieja from categorias where parent_id is null and lower(btrim(nombre)) = 'filtros hidráulicos de succión';
  select id into v_nueva from categorias where parent_id is null and lower(btrim(nombre)) = 'filtros hidráulicos';
  if v_vieja is not null and v_nueva is not null then
    select id into v_mag from categorias where parent_id = v_nueva and lower(btrim(nombre)) = 'filtros magneto-mecánicos';
    if v_mag is null then
      insert into categorias (nombre, parent_id, orden) values ('Filtros magneto-mecánicos', v_nueva, 0) returning id into v_mag;
    end if;
    -- productos de la raíz vieja (y de sus hijas) pasan a Filtros magneto-mecánicos
    update productos set categoria_id = v_mag
    where categoria_id = v_vieja or categoria_id in (select id from categorias where parent_id = v_vieja);
    delete from grupo_categorias where categoria_id = v_vieja or categoria_id in (select id from categorias where parent_id = v_vieja);
    delete from categorias where parent_id = v_vieja;
    delete from categorias where id = v_vieja;
  end if;
end $$;

-- 4) Colores por sección (los de la hoja "Lista Hydrom para imprimir")
with mapa(patron, color) as (values
  ('Válvulas auxiliares',                                   '#c5d9f1'),
  ('Válvulas de comando monoblock',                         '#bfbfbf'),
  ('%VCE 40%',                                              '#808080'),
  ('%VCM 60%',                                              '#404040'),
  ('%VCM 100%',                                             '#948a54'),
  ('Electroválvulas CETOP%',                                '#9bbb59'),
  ('Bombas hidráulicas manuales%',                          '#538dd5'),
  ('%engranaje Grupo 0%',                                   '#d8e4bc'),
  ('%engranaje Grupo 1 Serie A%',                           '#95b3d7'),
  ('%engranaje Grupo 1 Serie B%',                           '#da9694'),
  ('%engranaje Grupo 2%',                                   '#c4d79b'),
  ('%Grupo 3%',                                             '#b1a0c7'),
  ('%camión volcador%',                                     '#b1a0c7'),
  ('Elementos para camiones%',                              '#b1a0c7'),
  ('Bombas a pistones',                                     '#403151'),
  ('Bombas y motores a paleta',                             '#403151'),
  ('Multiplicadores%',                                      '#92cddc'),
  ('Cilindros hidráulicos',                                 '#fabf8f'),
  ('Filtros%',                                              '#a6a6a6'),
  ('Accesorios hidráulicos',                                '#262626'),
  ('Transmisión de potencia',                               '#595959'),
  ('Direcciones hidráulicas%',                              '#494529'),
  ('Motores hidráulicos orbitales',                         '#60497a'),
  ('Motores hidráulicos a pistones',                        '#ffc000'),
  ('Minicentrales%',                                        '#366092'),
  ('Mangueras%',                                            '#e26b0a'),
  ('Tomas de fuerza%',                                      '#632523')
)
update categorias c set color = m.color
from mapa m
where c.parent_id is null and c.nombre ilike m.patron;

-- las subcategorías toman el color de su raíz
update categorias h set color = r.color
from categorias r
where h.parent_id = r.id and r.parent_id is null and r.color is not null;

-- Verificación: raíces y su color (las que queden con color vacío no coincidieron con ninguna sección)
select nombre, color, (select count(*) from categorias h where h.parent_id = c.id) as subcategorias
from categorias c where parent_id is null order by nombre;
