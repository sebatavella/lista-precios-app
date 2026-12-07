-- Igual que la 020 pero para SKU de 11 dígitos sin puntos (10900012003 -> 10.900.012.003).
-- Son 17 productos (acoples rápidos, etc.). Se actualiza el mismo producto: se conservan
-- ids, fotos y códigos. Se puede correr más de una vez.

update productos p
set sku = regexp_replace(p.sku, '^(\d{2})(\d{3})(\d{3})(\d{3})$', '\1.\2.\3.\4')
where p.sku ~ '^\d{11}$'
  and not exists (
    select 1 from productos o
    where o.sku = regexp_replace(p.sku, '^(\d{2})(\d{3})(\d{3})(\d{3})$', '\1.\2.\3.\4')
  );

-- Verificación: debería dar 0
select count(*) as siguen_sin_puntos from productos where sku ~ '^\d{11}$';
