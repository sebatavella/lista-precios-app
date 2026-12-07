-- Marca las fotos que son de familia (no del producto exacto) para mostrar
-- "Imagen ilustrativa genérica" en la lista. Se puede correr más de una vez.
alter table productos add column if not exists imagen_generica boolean not null default false;
