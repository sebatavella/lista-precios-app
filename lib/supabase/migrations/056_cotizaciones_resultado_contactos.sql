-- 056: mejoras de CRM 3 y 4.
--  3) Resultado de las cotizaciones (ganada / perdida con motivo) y cierre automático de su seguimiento.
--  4) Varios contactos por ficha de la cartera, y con quién se habló en cada gestión.
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez). Requiere la 054.

alter table pedidos add column if not exists resultado text check (resultado is null or resultado in ('ganada','perdida'));
alter table pedidos add column if not exists motivo_resultado text;
alter table pedidos add column if not exists resultado_at timestamptz;
alter table pedidos add column if not exists resultado_por uuid references profiles(id) on delete set null;

-- Cuando una cotización se confirma o se convierte en pedido: queda ganada y se cierra su seguimiento automático
create or replace function cotizacion_ganada() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo_documento = 'cotizacion' and new.estado::text in ('confirmada','cumplido')
     and new.estado::text is distinct from old.estado::text then
    if new.resultado is null then
      new.resultado := 'ganada';
      new.resultado_at := now();
    end if;
    update acciones set estado = 'cerrada', cerrada_at = now(),
           nota_cierre = coalesce(nota_cierre, 'Cotización ' || case when new.estado::text = 'cumplido' then 'convertida en pedido' else 'confirmada' end)
     where origen = 'cotizacion' and origen_id = new.id::text and estado = 'pendiente';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_cotizacion_ganada on pedidos;
create trigger trg_cotizacion_ganada before update of estado on pedidos
  for each row execute function cotizacion_ganada();

-- Contactos de cada empresa de la cartera
create table if not exists cuenta_contactos (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references cuentas(id) on delete cascade,
  nombre text not null,
  cargo text,             -- Compras, Mantenimiento, Ingeniería, Dueño...
  telefono text,
  email text,
  notas text,
  activo boolean not null default true,
  creado_por uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_cuenta_contactos on cuenta_contactos (cuenta_id) where activo;
alter table cuenta_contactos enable row level security;

alter table visitas add column if not exists contacto_id uuid references cuenta_contactos(id) on delete set null;
