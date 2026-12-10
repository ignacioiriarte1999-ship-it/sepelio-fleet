-- El servidor (service_role) necesita leer las suscripciones para despachar los push. Las tablas nuevas no
-- heredan permisos (rls.sql los quita por defecto), así que se dan como al resto: sin DELETE.
grant select, insert, update on public.suscripciones_push to service_role;
