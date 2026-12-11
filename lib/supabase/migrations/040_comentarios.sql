-- Comentarios de los usuarios (errores, mejoras, otros) para que el equipo los vea en Admin > Comentarios.
-- Solo se accede desde el servidor (clave de servicio): sin políticas = nadie más entra. Se puede correr más de una vez.
create table if not exists comentarios (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid references profiles on delete set null,
  usuario_nombre text,
  usuario_email text,
  rol text,
  tipo text not null default 'otro' check (tipo in ('bug','mejora','otro')),
  mensaje text not null check (char_length(mensaje) between 3 and 4000),
  pagina text,
  navegador text,
  estado text not null default 'nuevo' check (estado in ('nuevo','en_curso','resuelto','descartado')),
  nota_admin text,
  created_at timestamptz not null default now(),
  actualizado_at timestamptz
);
create index if not exists idx_comentarios_estado on comentarios (estado, created_at desc);
create index if not exists idx_comentarios_usuario on comentarios (usuario_id, created_at desc);
alter table comentarios enable row level security;
