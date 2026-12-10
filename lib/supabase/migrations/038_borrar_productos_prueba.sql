-- Borra 12 productos de prueba/duplicados: sin categoría, inactivos y sin ningún pedido.
-- Las condiciones extra evitan borrar algo distinto si se corre más de una vez.
delete from productos p
 where p.categoria_id is null
   and p.activo = false
   and p.sku in ('0.000.001.010','0.000.001.011','0.000.001.012','0.000.001.013','0.000.001.014',
                 '0.000.001.015','0.000.001.016','0.000.001.017','0.000.001.018',
                 '7.202.512.022','7.212.512.022','7212512022')
   and not exists (select 1 from pedido_items i where i.producto_id = p.id);

-- Control: debe devolver 0 filas
select sku, nombre from productos where categoria_id is null;
