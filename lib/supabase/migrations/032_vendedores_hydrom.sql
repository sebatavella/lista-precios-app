-- Carga los vendedores / backoffice de Hydrom como contactos (sin usuario todavía).
-- El usuario se genera después desde Admin > Vendedores. Se puede correr más de una vez.
insert into vendedores (nombre, email, telefono_whatsapp, activo, ve_todos_clientes, distribuidor_id)
select v.nombre, v.email, v.tel, true, v.todos, null
from (values
  ('Maximiliano Portal', 'ventas@hydromsrl.com.ar',  '5493512104269', true),
  ('Verónica Brasca',    'ventas@hydromsrl.com.ar',  '5493512141244', true),
  ('Matías Ramallo',     'mramallo@hydromsrl.com.ar','5493515999030', false),
  ('Horacio Suarez',     'hsuarez@hydromsrl.com.ar', '5493516132687', true)
) as v(nombre, email, tel, todos)
where not exists (select 1 from vendedores x where x.telefono_whatsapp = v.tel and x.distribuidor_id is null);

select nombre, email, telefono_whatsapp, ve_todos_clientes, perfil_id is not null as con_usuario
from vendedores where distribuidor_id is null order by nombre;
