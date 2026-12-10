-- Fotos genéricas más precisas para las familias 0.001 (Grupo 1), 0.002 (Grupo 2) y 1.000 (mezcla):
-- según el nombre del producto se le da la foto de la categoría que corresponde (kits, repuestos,
-- codos y bridas, cuerpos de bomba, componentes de cilindro, multiplicadores).
-- Solo toca productos con foto genérica (imagen_generica = true): nunca pisa una foto propia.
-- Si la categoría destino no tiene foto, el producto queda como estaba. Se puede correr varias veces.
create or replace function pg_temp.foto_cat(p_padre text, p_nombre text) returns text language sql as $$
  select c.imagen_url from categorias c
  left join categorias p on p.id = c.parent_id
  where c.nombre = p_nombre and (p_padre is null or p.nombre = p_padre)
    and c.imagen_url is not null and c.imagen_url <> ''
  order by c.id limit 1;
$$;

with base as (
  select id, sku, nombre,
    lower(nombre) as n,
    case
      when sku like '0.002.%' or nombre ~* '(^|[^a-z0-9])(b?g2[a-z]?)([^a-z0-9]|$)' then 'G2'
      when nombre ~* '(^|[^a-z0-9])b?g1b([^a-z0-9]|$)' then 'G1B'
      else 'G1A'
    end as grupo
  from productos
  where imagen_generica = true
    and (sku like '0.001.%' or sku like '0.002.%' or sku like '1.000.%')
),
tipo as (
  select *,
    case
      when n ~ 'kit.*(repar|reapar)|reparaci' then 'kit'
      when n ~ 'codo|brida' then 'codo'
      when sku like '1.000.%' and n ~ 'cuerpo' and n ~ 'nodular' then 'cuerpo_nodular'
      when sku like '1.000.%' and n ~ 'cuerpo' then 'cuerpo'
      when sku like '1.000.%' and n ~ 'multiplicador' then 'multiplicador'
      when sku like '1.000.%' and n ~ 'pist[oó]n|aro |gu[ií]a|culote|casoleta|v[aá]stago|horquilla|chapa|soporte|cilindro|raspador|retén de v|buje sinterizado' then 'cilindro'
      else 'repuesto'
    end as tipo
  from base
),
destino as (
  select id,
    case
      when tipo = 'kit' and grupo = 'G2'  then pg_temp.foto_cat('Grupo 2 Serie B y Serie C', 'Kits de reparación')
      when tipo = 'kit' and grupo = 'G1B' then pg_temp.foto_cat('Grupo 1 Serie B', 'Kits de reparación')
      when tipo = 'kit'                   then pg_temp.foto_cat('Grupo 1 Serie A', 'Kits de reparación')
      when tipo = 'codo' and grupo = 'G2'  then pg_temp.foto_cat('Grupo 2 Serie B y Serie C', 'Codos y bridas bomba Grupo 2')
      when tipo = 'codo' and grupo = 'G1B' then pg_temp.foto_cat('Grupo 1 Serie B', 'Codos bomba Grupo 1 B')
      when tipo = 'codo'                   then pg_temp.foto_cat('Grupo 1 Serie A', 'Codos y bridas bomba Grupo 1 A')
      when tipo = 'cuerpo_nodular' then pg_temp.foto_cat(null, 'Bombas hidráulicas Grupo 2 B fundición nodular')
      when tipo = 'cuerpo' and grupo = 'G2'  then pg_temp.foto_cat(null, 'Bombas hidráulicas Grupo 2 B')
      when tipo = 'cuerpo' and grupo = 'G1B' then pg_temp.foto_cat(null, 'Bombas hidráulicas Grupo 1 B')
      when tipo = 'cuerpo'                   then pg_temp.foto_cat(null, 'Bombas hidráulicas Grupo 1 A')
      when tipo = 'multiplicador' then pg_temp.foto_cat(null, 'Repuestos de multiplicadores de velocidad')
      when tipo = 'cilindro'      then pg_temp.foto_cat(null, 'Otros componentes de cilindros hidráulicos')
      when grupo = 'G2'  then pg_temp.foto_cat('Grupo 2 Serie B y Serie C', 'Repuestos')
      when grupo = 'G1B' then pg_temp.foto_cat('Grupo 1 Serie B', 'Repuestos')
      else pg_temp.foto_cat('Grupo 1 Serie A', 'Repuestos')
    end as url
  from tipo
)
update productos p set imagen_url = d.url
  from destino d
 where p.id = d.id and d.url is not null and p.imagen_url is distinct from d.url;

-- Control: cuántos productos de estas familias quedaron con cada foto
select split_part(sku,'.',1)||'.'||split_part(sku,'.',2) as familia, imagen_url, count(*) as productos
  from productos
 where sku like '0.001.%' or sku like '0.002.%' or sku like '1.000.%'
 group by 1,2 order by 1, 3 desc;
