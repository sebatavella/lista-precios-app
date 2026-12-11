-- 045: CONTROL (solo consulta, no modifica nada). Correr y mirar los resultados.

-- 1) Códigos de la guía de aplicaciones que no tienen producto activo (¿están inactivos o no existen?)
select a.sku,
       case when p.id is null then 'NO EXISTE en productos' when not p.activo then 'existe pero está INACTIVO' else 'ok' end as estado,
       p.nombre, p.precio_neto, p.moneda,
       string_agg(distinct a.marca || ' ' || coalesce(a.modelos, ''), ' | ') as usado_en
from aplicaciones a
left join productos p on p.sku = a.sku
where p.id is null or not p.activo
group by a.sku, p.id, p.nombre, p.precio_neto, p.moneda, p.activo
order by 1;

-- 2) Productos activos en pesos con precio sospechosamente bajo (< 1.000)
select sku, nombre, precio_neto, moneda from productos
where activo and moneda::text = 'ARS' and precio_neto is not null and precio_neto < 1000
order by precio_neto;

-- 3) Productos activos con nombre muy corto o vacío
select sku, nombre, precio_neto, moneda from productos
where activo and (nombre is null or length(trim(nombre)) < 5)
order by sku;
