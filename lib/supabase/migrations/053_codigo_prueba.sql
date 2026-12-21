-- 053: código del cliente en la base Prueba de Bejerman (SBDAPRHY), que es distinto del de Hydrom.
-- Lo usa lista_bejerman.py para asociar; si está vacío, asocia por CUIT o por razón social.
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez). Requiere la 051.
alter table cuentas add column if not exists codigo_prueba text;
create index if not exists idx_cuentas_prueba on cuentas (codigo_prueba);
