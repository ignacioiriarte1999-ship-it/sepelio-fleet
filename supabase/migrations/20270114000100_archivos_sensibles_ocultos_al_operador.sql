-- Los metadatos de archivos «sensibles» (documentos de personas) ya no los lee el operador.
-- Antes, la política de la tabla `archivos` le mostraba todas las filas (nombre original del archivo, ruta y huella),
-- aunque Storage le negara el contenido y no viera los documentos: el nombre de un archivo puede traer datos de la
-- persona (por ejemplo «licencia-apellido.png»). Ahora coincide con Storage: admin y gerente ven todo; el operador,
-- todo menos lo sensible; y cada usuario sigue viendo lo que subió él mismo.
drop policy archivos_select on public.archivos;
create policy archivos_select on public.archivos for select to authenticated
  using ((select public.es_rol('admin','gerente'))
         or ((select public.es_rol('operador')) and clasificacion <> 'sensible')
         or (creado_por = (select auth.uid()) and (select public.mi_rol()) is not null));
