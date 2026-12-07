-- Normaliza los SKU de 10 dígitos sin puntos (1000010038) al formato con puntos
-- que usa la hoja y Bejerman (1.000.010.038).
-- Es un UPDATE sobre el mismo producto: se conservan ids, fotos, códigos de
-- configurador y el historial de pedidos (que guarda su propia copia del SKU).
-- Se puede correr más de una vez.

-- 1) Vista previa
select
  count(*) filter (where sku ~ '^\d{10}$')                                   as sin_puntos,
  count(*) filter (where sku ~ '^\d{10}$' and exists (
      select 1 from productos o
      where o.sku = regexp_replace(productos.sku, '^(\d)(\d{3})(\d{3})(\d{3})$', '\1.\2.\3.\4'))) as ya_existe_con_puntos
from productos;

-- 2) Normalizar (salta los que ya existan con puntos, para no chocar con la clave única)
update productos p
set sku = regexp_replace(p.sku, '^(\d)(\d{3})(\d{3})(\d{3})$', '\1.\2.\3.\4')
where p.sku ~ '^\d{10}$'
  and not exists (
    select 1 from productos o
    where o.sku = regexp_replace(p.sku, '^(\d)(\d{3})(\d{3})(\d{3})$', '\1.\2.\3.\4')
  );

-- 3) Verificación: debería quedar en 0 (o solo los que chocaban)
select count(*) as siguen_sin_puntos from productos where sku ~ '^\d{10}$';
