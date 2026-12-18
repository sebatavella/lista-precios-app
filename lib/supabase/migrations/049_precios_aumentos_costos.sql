-- 049: Precios por aumentos y por costo
-- Ejecutar en Supabase -> SQL Editor (se puede correr más de una vez).
--
-- Grupos de aumento (como las filas de la hoja "Aumentos"): cada aumento aplicado queda registrado
-- y cada cambio de precio queda en el historial (se puede revertir un aumento completo).
-- Además deja preparados el costo y el margen para la carga de costos (paso siguiente).

create table if not exists grupos_aumento (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  orden int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists aumentos (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references grupos_aumento on delete cascade,
  fecha date not null,
  factor numeric(10,6) not null check (factor > 0),
  nota text,
  productos_afectados int not null default 0,
  aplicado_por uuid references profiles on delete set null,
  revertido_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_aumentos_grupo on aumentos (grupo_id, fecha desc);

-- Grupo por categoría (las subcategorías heredan): uno para productos en pesos y otro para los de dólares
alter table categorias add column if not exists grupo_aumento_id uuid references grupos_aumento on delete set null;
alter table categorias add column if not exists grupo_aumento_usd_id uuid references grupos_aumento on delete set null;
alter table categorias add column if not exists margen numeric(8,3);

-- Excepciones por producto + costo (para el paso de carga de costos)
alter table productos add column if not exists grupo_aumento_id uuid references grupos_aumento on delete set null;
alter table productos add column if not exists margen numeric(8,3);
alter table productos add column if not exists costo numeric(14,4);
alter table productos add column if not exists costo_fecha date;

create table if not exists historial_precios (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references productos on delete cascade,
  sku text not null,
  precio_anterior numeric(14,2),
  precio_nuevo numeric(14,2),
  moneda text,
  motivo text not null,
  detalle text,
  aumento_id uuid references aumentos on delete set null,
  created_by uuid references profiles on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_historial_producto on historial_precios (producto_id, created_at desc);
create index if not exists idx_historial_aumento on historial_precios (aumento_id);

-- Solo el servidor lee y escribe estas tablas
alter table grupos_aumento enable row level security;
alter table aumentos enable row level security;
alter table historial_precios enable row level security;

insert into grupos_aumento (nombre, orden) values
  ('05C CETOP 3', 0),
  ('01A SECUENCIA', 1),
  ('01B RET PIL', 2),
  ('01B RET PIL USD', 3),
  ('01B RET PIL USD S/E', 4),
  ('01C CONTRABALANCEO', 5),
  ('01C CONTRABALANCEO USD', 6),
  ('01D RET EN LINEA', 7),
  ('01D RET EN LINEA USD', 8),
  ('01E DIV CAUDAL', 9),
  ('01E DIVISORAS DE CAUDAL USD', 10),
  ('01F DIV PROPOR', 11),
  ('01G DERIVADORAS', 12),
  ('01G DERIVADORAS USD', 13),
  ('01H REG PRESION', 14),
  ('01H REGULADORAS DE PRESIÓN USD', 15),
  ('01I PRIORITARIA', 16),
  ('01J ANTICHOQUE', 17),
  ('01J VALVULAS ANTICHOQUE USD', 18),
  ('01K RESTRICTORA BIDIRECCIONAL', 19),
  ('01K RESTRICTORA BIDIRECCIONAL USD', 20),
  ('01L UNIDIRECCIONAL', 21),
  ('01L RESTRICTORA UNIDIRECCIONAL USD', 22),
  ('01M LLAVES DE PASO', 23),
  ('01N VALVULAS ESFÉRICAS USD', 24),
  ('01Ñ FILTRO EN LINEA', 25),
  ('01O FRENO HIDRAULICO', 26),
  ('01O FRENO HIDRAULICO USD', 27),
  ('02A VCD50', 28),
  ('02BC REP VCD 50', 29),
  ('02D VCD 40 USD', 30),
  ('02D VCD 80', 31),
  ('02I VCD 80 USD', 32),
  ('03A VCE 40 USD', 33),
  ('03A VCM 60', 34),
  ('04A VCM 100', 35),
  ('04BCD REPUESTOS', 36),
  ('06A CETOP 3 USD', 37),
  ('06ABOMBAS MANUALES', 38),
  ('08A BG1A', 39),
  ('08F CODOS Y BRIDAS G1A', 40),
  ('05A BOMBAS G0 USD', 41),
  ('09A BG1B', 42),
  ('10ABCDE BG2B', 43),
  ('10J FORD-NEW HOLLAND USD', 44),
  ('12A MULT VOLADIZO', 45),
  ('12A MULTI REFORZADO BIS', 46),
  ('13ABC CILINDROS HIDRÁULICOS', 47),
  ('13FGHIJKL PARTES CILINDROS', 48),
  ('13I JUEGO DE SELLOS', 49),
  ('AUMENTO COLECTORES', 50),
  ('15O SOPORTES CAÑERÍA', 51),
  ('16A BOMBAS A PISTONES USD', 52),
  ('16C TAPAS ADAPT', 53),
  ('16D COLUMNA DE DIR', 54),
  ('17A BOMBAS A PALETA USD', 55),
  ('19C CILINDROS USD', 56),
  ('19Ñ TUBOS Y BARRAS USD', 57),
  ('20 FILTROS USD', 58),
  ('21 ACOPLES/BC /Niveles USD', 59),
  ('21D INTERCAMBIADORES DE CALOR USD', 60),
  ('21J MANOMETROS USD', 61),
  ('21K PRESOSTATOS USD', 62),
  ('21P ACOPLES RAPIDOS USD', 63),
  ('22A DHI USD', 64),
  ('23A MOTORES ORBITALES USD', 65),
  ('25 MINICENTRALES USD', 66),
  ('26 MANGUERAS USD', 67),
  ('VOLCADOR 03', 68),
  ('BUJES SINTERIZADOS', 69),
  ('AUMENTO 07', 70),
  ('AUMENTO 08', 71),
  ('AUMENTO 09', 72),
  ('28 TOMAS DE FUERZAS HYDROM', 73),
  ('15A ACOPLES ADA', 74),
  ('14A FILTROS MAGNETO MEC', 75),
  ('15P ACOPLES RAPIDOS', 76),
  ('15R DEPOSITOS', 77),
  ('AUMENTO TOMAS DE FUERZA', 78),
  ('15Q CONTROL REMOTO', 79),
  ('15S ELECTR NEUMATICAS', 80),
  ('20M TERMINALES', 81)
on conflict (nombre) do nothing;
