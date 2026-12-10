-- Los productos sin foto toman la foto de su categoría (o, si esa no tiene, la de la
-- categoría padre más cercana que la tenga) y quedan marcados como "Imagen ilustrativa genérica".
-- Solo completa productos SIN foto: nunca pisa una foto propia ni una de familia ya cargada.
-- Se puede correr más de una vez (por ejemplo después de subir más fotos de categorías).
with recursive cadena as (
  select id as origen, id, parent_id, imagen_url, 0 as nivel from categorias
  union all
  select c.origen, p.id, p.parent_id, p.imagen_url, c.nivel + 1
  from cadena c join categorias p on p.id = c.parent_id
  where c.nivel < 6
),
foto_por_categoria as (
  select distinct on (origen) origen as categoria_id, imagen_url
  from cadena
  where imagen_url is not null and imagen_url <> ''
  order by origen, nivel
)
update productos p
   set imagen_url = f.imagen_url,
       imagen_generica = true
  from foto_por_categoria f
 where p.categoria_id = f.categoria_id
   and (p.imagen_url is null or p.imagen_url = '');

-- Control: cuántos productos siguen sin foto y en qué categoría
select coalesce(c.nombre, '(sin categoría)') as categoria, count(*) as sin_foto
  from productos p left join categorias c on c.id = p.categoria_id
 where p.imagen_url is null or p.imagen_url = ''
 group by 1 order by 2 desc;
