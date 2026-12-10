-- Mail propio de Maximiliano Portal (antes compartía ventas@ con Verónica).
-- Solo si todavía no tiene usuario generado (si ya lo tiene, el mail se cambia desde Admin > Vendedores).
update vendedores
   set email = 'backoffice@hydromsrl.com.ar'
 where distribuidor_id is null
   and telefono_whatsapp = '5493512104269'
   and perfil_id is null;

select nombre, email, telefono_whatsapp, ve_todos_clientes, perfil_id is not null as con_usuario
from vendedores where distribuidor_id is null order by nombre;
