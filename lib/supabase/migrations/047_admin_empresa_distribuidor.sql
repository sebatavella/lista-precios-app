-- 047: administrador adicional de un distribuidor.
-- Es un vendedor del distribuidor (con su propio usuario) que además puede gestionar el equipo de ventas.
-- Ve todos los clientes del distribuidor. Solo el distribuidor titular (o Hydrom) lo designa.
alter table vendedores add column if not exists admin_empresa boolean not null default false;
