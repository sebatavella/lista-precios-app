-- Las subcategorías que quedaron con el azul por defecto (#1e40af) toman el color de su categoría padre.
-- Dos pasadas por si hay tres niveles. Se puede correr más de una vez.
update categorias c set color = p.color
from categorias p
where c.parent_id = p.id and c.color = '#1e40af' and p.color is not null and p.color <> '#1e40af';
update categorias c set color = p.color
from categorias p
where c.parent_id = p.id and c.color = '#1e40af' and p.color is not null and p.color <> '#1e40af';

-- Verificación: subcategorías que siguen en azul por defecto (debería estar vacío o ser a propósito)
select coalesce(p.nombre || ' / ', '') || c.nombre as categoria, c.color
from categorias c left join categorias p on p.id = c.parent_id
where c.color = '#1e40af' or c.color is null
order by 1;
