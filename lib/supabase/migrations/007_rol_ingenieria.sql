-- Rol "Ingeniería de producto"
-- Puede: codificador de válvulas, catálogos técnicos (PDF), datos de herramientas y subir fotos de productos.
-- No puede: precios, descuentos, clientes, pedidos, cotizaciones (esas tablas siguen siendo solo de admin/supervisor).
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez).

-- 1) Que la base acepte el rol (sirve si profiles.rol es enum o si tiene un check)
do $$
declare c record; vals text;
begin
  if exists (select 1 from pg_type where typname = 'rol_t') then
    alter type rol_t add value if not exists 'ingenieria';
  end if;

  -- Si la columna es texto con un check de roles, se rehace incluyendo 'ingenieria'
  for c in
    select conname from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%supervisor%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
    execute 'alter table public.profiles add constraint profiles_rol_check
             check (rol::text in (''admin'',''supervisor'',''ingenieria'',''distribuidor'',''vendedor'',''cliente''))';
  end loop;
end $$;

-- 2) Función de sesión (compara como texto para no depender del tipo de la columna)
create or replace function public.es_ingenieria()
returns boolean language sql security definer stable
set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and rol::text = 'ingenieria'
  );
$$;

-- 3) Escritura solo en las tablas técnicas (la lectura ya la cubren las políticas existentes)
do $$
declare t text;
begin
  foreach t in array array['catalogos_tecnicos','camisas','vastagos','motores'] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop policy if exists "Ingenieria gestiona" on public.%I', t);
      execute format('create policy "Ingenieria gestiona" on public.%I for all
                      using (public.es_ingenieria()) with check (public.es_ingenieria())', t);
    end if;
  end loop;
end $$;

-- Verificación (opcional): select policyname, tablename from pg_policies where policyname = 'Ingenieria gestiona';
