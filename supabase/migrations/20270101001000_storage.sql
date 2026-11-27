-- =============================================================================
-- SEPELIO FLEET V1.0 · 0010 · Storage privado para documentos y comprobantes
-- =============================================================================
-- Convención de rutas:  <carpeta>/<uuid-de-la-entidad>/<archivo>
--   carpeta ∈ vehiculos | choferes | gastos | combustible | mantenimiento | novedades
-- Acceso solo mediante URL firmada de vida corta (server-side). Sin buckets públicos.
-- Sin políticas UPDATE/DELETE: los objetos subidos son inmutables e imborrables por API.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documentos',   'documentos',   false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp']),
  ('comprobantes', 'comprobantes', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lectura: staff ve todo, salvo la carpeta "choferes" (datos personales: admin/gerente).
-- Cada usuario siempre puede leer lo que subió él mismo.
create policy sf_objetos_select on storage.objects for select to authenticated
  using (
    bucket_id in ('documentos','comprobantes')
    and (
      (select public.es_rol('admin','gerente'))
      or ((select public.es_rol('operador')) and (storage.foldername(name))[1] <> 'choferes')
      or (owner_id = (select auth.uid())::text and (select public.mi_rol()) is not null)
    )
  );

-- Escritura: roles operativos, solo en carpetas conocidas.
create policy sf_objetos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('documentos','comprobantes')
    and (select public.es_rol('admin','gerente','operador','chofer'))
    and (storage.foldername(name))[1] in ('vehiculos','choferes','gastos','combustible','mantenimiento','novedades')
  );
