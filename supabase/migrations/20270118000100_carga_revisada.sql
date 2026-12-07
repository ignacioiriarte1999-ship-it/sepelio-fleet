-- =============================================================================
-- SEPELIO FLEET · Dar por revisada una carga de combustible
-- =============================================================================
-- Una carga queda «para revisar» si los litros superan el tanque o el km salta demasiado. Hasta ahora la única salida
-- era anularla. Ahora admin u operador pueden confirmarla: se quita la marca de la carga y de su lectura de km
-- (que solo un admin puede editar directo), se cierra el aviso y la auditoría registra quién lo hizo.
-- El motivo original se conserva como historia.

create or replace function public.marcar_carga_revisada(p_carga uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_lectura uuid;
begin
  if not public.es_rol('admin', 'operador') then
    raise exception 'Solo admin u operador pueden dar por revisada una carga' using errcode = 'insufficient_privilege';
  end if;
  update public.cargas_combustible set requiere_revision = false
   where id = p_carga and anulado_at is null and requiere_revision
  returning lectura_odometro_id into v_lectura;
  if not found then
    raise exception 'La carga no existe, está anulada o ya estaba revisada' using errcode = 'no_data_found';
  end if;
  update public.lecturas_odometro set requiere_revision = false where id = v_lectura and requiere_revision;
end $$;

revoke all on function public.marcar_carga_revisada(uuid) from public, anon;
grant execute on function public.marcar_carga_revisada(uuid) to authenticated;
