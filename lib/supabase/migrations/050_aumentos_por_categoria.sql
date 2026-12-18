-- 050: los aumentos se aplican por categoría (o por lista de códigos) en vez de por "grupos de aumento".
-- Reemplaza los grupos de la migración 049. Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez).

do $$
begin
  -- Si ya se aplicó algún aumento con el esquema anterior, hay que revertirlo antes (desde Admin -> Precios)
  if exists (select 1 from information_schema.columns where table_name = 'aumentos' and column_name = 'grupo_id')
     and exists (select 1 from aumentos where revertido_at is null) then
    raise exception 'Hay aumentos aplicados sin revertir. Revertilos desde Admin -> Precios y volvé a correr este script.';
  end if;
end $$;

alter table aumentos drop column if exists grupo_id;
alter table aumentos add column if not exists categoria_ids uuid[] not null default '{}';
alter table aumentos add column if not exists skus text[] not null default '{}';
alter table aumentos add column if not exists moneda text;           -- null = pesos y dólares
alter table aumentos add column if not exists alcance_texto text;    -- descripción legible (categorías, códigos, moneda)

alter table categorias drop column if exists grupo_aumento_id;
alter table categorias drop column if exists grupo_aumento_usd_id;
alter table productos drop column if exists grupo_aumento_id;
drop table if exists grupos_aumento cascade;
