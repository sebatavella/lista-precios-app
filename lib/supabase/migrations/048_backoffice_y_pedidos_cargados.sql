-- 048: flujo vendedor -> backoffice (pedido confirmado por vendedor, pendiente de carga) y estado "caducado"
-- Los valores nuevos del enum no se usan en este mismo script, así que se puede correr completo.

alter type estado_pedido_t add value if not exists 'caducado';
alter type estado_pedido_t add value if not exists 'confirmado_vendedor';
alter type estado_pedido_t add value if not exists 'cargado';

-- Backoffice que atiende a cada vendedor de Hydrom (un usuario admin o supervisor)
alter table vendedores add column if not exists backoffice_id uuid references profiles(id) on delete set null;

-- Trazabilidad de la carga en el sistema (Bejerman)
alter table pedidos add column if not exists derivado_a uuid references profiles(id) on delete set null;
alter table pedidos add column if not exists confirmado_vendedor_at timestamptz;
alter table pedidos add column if not exists cargado_por uuid references profiles(id) on delete set null;
alter table pedidos add column if not exists cargado_at timestamptz;
alter table pedidos add column if not exists numero_sistema text;

create index if not exists idx_pedidos_derivado on pedidos (derivado_a) where derivado_a is not null;
