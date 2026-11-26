-- 1) Agregar campo "tipo"
alter table productos add column if not exists tipo text;
create index if not exists idx_productos_tipo on productos (tipo);

-- 2) Permitir precio NULL para "consultar"
alter table productos alter column precio_neto drop not null;
alter table productos drop constraint if exists productos_precio_neto_check;
alter table productos add constraint productos_precio_no_negativo
  check (precio_neto is null or precio_neto >= 0);

-- 3) Reglas de descuento ahora van por "tipo", no por familia
alter table reglas_descuento drop column if exists familia_id;
alter table reglas_descuento add column if not exists tipo text;
-- (dejamos tipo nullable solo para no romper si había filas; el importador lo exige)
create index if not exists idx_reglas_tipo on reglas_descuento (tipo) where activo;

-- 4) Podemos borrar la tabla familias si ya no la vamos a usar
-- (descomentá si querés limpiar; si tenés datos ahí, exportalos antes)
-- drop table if exists familias cascade;