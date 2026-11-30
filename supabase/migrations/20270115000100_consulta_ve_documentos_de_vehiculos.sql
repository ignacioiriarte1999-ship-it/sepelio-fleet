-- El rol «consulta» puede abrir los documentos de los vehículos (seguro, RTO, etc.), en solo lectura.
-- Antes veía el documento en la ficha del vehículo pero al abrirlo le daba 404: ni la tabla `archivos` ni Storage se lo permitían.
-- Se abre lo mínimo: solo archivos que pertenecen a un documento de VEHÍCULO (carpeta «vehiculos» del bucket «documentos»).
-- Siguen cerrados para consulta los documentos de personas, los comprobantes de gastos y cargas, y las fotos de novedades.

drop policy archivos_select on public.archivos;
create policy archivos_select on public.archivos for select to authenticated
  using ((select public.es_rol('admin','gerente'))
         or ((select public.es_rol('operador')) and clasificacion <> 'sensible')
         or ((select public.es_rol('consulta'))
             and exists (select 1 from public.documentos d where d.archivo_id = archivos.id and d.vehiculo_id is not null))
         or (creado_por = (select auth.uid()) and (select public.mi_rol()) is not null));

drop policy sf_objetos_select on storage.objects;
create policy sf_objetos_select on storage.objects for select to authenticated
  using (
    bucket_id in ('documentos','comprobantes')
    and (
      (select public.es_rol('admin','gerente'))
      or ((select public.es_rol('operador')) and (storage.foldername(name))[1] <> 'choferes')
      or ((select public.es_rol('consulta')) and bucket_id = 'documentos' and (storage.foldername(name))[1] = 'vehiculos')
      or (owner_id = (select auth.uid())::text and (select public.mi_rol()) is not null)
    )
  );
