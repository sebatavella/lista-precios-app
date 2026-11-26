-- ============ EXTENSIONES ============
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ============ TIPOS ============
create type moneda_t as enum ('ARS','USD');
create type rol_t as enum ('admin','supervisor','vendedor','cliente');
create type estado_pedido_t as enum ('pendiente','confirmado','rechazado','entregado');

-- ============ PROFILES (extiende auth.users) ============
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  rol rol_t not null default 'cliente',
  nombre text,
  created_at timestamptz not null default now()
);

-- ============ VENDEDORES ============
create table vendedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono_whatsapp text not null,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============ CLIENTES ============
create table clientes (
  id uuid primary key references profiles on delete cascade,
  email text unique not null,
  telefono text,
  descuento_pct numeric(5,2) not null default 0 check (descuento_pct between 0 and 100),
  vendedor_id uuid references vendedores,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============ CATEGORIAS Y FAMILIAS ============
create table categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  parent_id uuid references categorias on delete set null,
  orden int not null default 0
);

create table familias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique
);

-- ============ PRODUCTOS ============
create table productos (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  nombre text not null,
  descripcion text,
  categoria_id uuid references categorias,
  familia_id uuid references familias,
  moneda moneda_t not null,
  precio_neto numeric(14,2) not null check (precio_neto >= 0),
  iva_pct numeric(5,2) not null default 21 check (iva_pct between 0 and 100),
  imagen_url text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_productos_busqueda on productos using gin (nombre gin_trgm_ops);
create index idx_productos_sku on productos (sku);
create index idx_productos_categoria on productos (categoria_id);
create index idx_productos_familia on productos (familia_id);
create index idx_productos_moneda on productos (moneda) where activo;

-- ============ REGLAS DE DESCUENTO POR CANTIDAD ============
create table reglas_descuento (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  familia_id uuid not null references familias on delete cascade,
  cantidad_minima numeric(12,3) not null check (cantidad_minima > 0),
  descuento_pct numeric(5,2) not null check (descuento_pct between 0 and 100),
  activo boolean not null default true
);
create index idx_reglas_familia on reglas_descuento (familia_id) where activo;

-- ============ PEDIDOS ============
create table pedidos (
  id uuid primary key default gen_random_uuid(),
  numero serial,
  cliente_id uuid not null references clientes,
  vendedor_id uuid references vendedores,
  moneda moneda_t not null,
  estado estado_pedido_t not null default 'pendiente',
  subtotal_neto_bruto numeric(14,2) not null default 0,
  descuento_cliente_monto numeric(14,2) not null default 0,
  subtotal_neto_final numeric(14,2) not null default 0,
  iva_monto numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  notas text,
  created_at timestamptz not null default now(),
  confirmado_por uuid references profiles,
  confirmado_at timestamptz
);

create table pedido_items (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references pedidos on delete cascade,
  producto_id uuid not null references productos,
  sku_snapshot text not null,
  nombre_snapshot text not null,
  cantidad numeric(12,3) not null check (cantidad > 0),
  precio_neto_snapshot numeric(14,2) not null,
  iva_pct_snapshot numeric(5,2) not null,
  descuento_cantidad_pct numeric(5,2) not null default 0,
  precio_neto_con_dto_cant numeric(14,2) not null,
  subtotal_neto_linea numeric(14,2) not null
);
create index idx_pedido_items_pedido on pedido_items (pedido_id);

-- ============ INVITACIONES ============
create table invitaciones (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  cliente_data jsonb not null,
  token uuid not null default gen_random_uuid(),
  expira_at timestamptz not null default (now() + interval '7 days'),
  usada boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============ CONFIG ============
create table config (
  key text primary key,
  value jsonb not null
);
insert into config (key, value) values
  ('whatsapp_default', '"5491100000000"'::jsonb);