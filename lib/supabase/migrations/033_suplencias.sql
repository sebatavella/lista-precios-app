-- Suplente por licencia: mientras dura, los pedidos de los clientes del vendedor se avisan por
-- WhatsApp al suplente, y el suplente ve esos clientes. Vuelve solo al pasar la fecha "hasta".
alter table vendedores add column if not exists suplente_id uuid references vendedores(id) on delete set null;
alter table vendedores add column if not exists suplente_desde date;
alter table vendedores add column if not exists suplente_hasta date;
