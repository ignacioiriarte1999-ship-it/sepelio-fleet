-- =============================================================================
-- SEPELIO FLEET · Capacidad por separado: tanque de nafta/gasoil (litros) y GNC (m³)
-- =============================================================================
-- capacidad_tanque_l: obligatoria solo si el vehículo usa nafta o gasoil (un vehículo solo a GNC no la tiene).
-- capacidad_gnc_m3: lo que carga el equipo de GNC, en m³ (como se cobra en la estación). La pide el formulario;
--   la base no la exige para no trabar vehículos dados de alta antes de este cambio.
-- Una carga de GNC que supera la capacidad de GNC queda para revisión, igual que la de líquido con el tanque.

alter table public.vehiculos add column capacidad_gnc_m3 numeric(6,2) check (capacidad_gnc_m3 > 0);
alter table public.vehiculos alter column capacidad_tanque_l drop not null;
alter table public.vehiculos add constraint vehiculos_capacidad_liquido_ck
  check (capacidad_tanque_l is not null or not (combustibles && array['nafta', 'gasoil']::tipo_combustible[]));

create or replace function public.trg_vehiculo_combustibles() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  -- Compatibilidad: quien cambia solo «combustible» (código viejo, importador) cambia la lista entera.
  if tg_op = 'UPDATE' and new.combustibles is not distinct from old.combustibles and new.combustible is distinct from old.combustible then
    new.combustibles := array[new.combustible];
  end if;
  if new.combustibles is null or cardinality(new.combustibles) = 0 then
    new.combustibles := array[new.combustible];
  end if;
  -- Sin repetidos y en orden fijo (nafta, gasoil, gnc); el principal es el primero.
  new.combustibles := array(select distinct x from unnest(new.combustibles) x where x is not null order by x);
  if cardinality(new.combustibles) = 0 then
    raise exception 'Indicá al menos un combustible' using errcode = 'check_violation';
  end if;
  new.combustible := new.combustibles[1];
  -- Cada capacidad solo tiene sentido si el vehículo usa ese combustible.
  if not ('gnc' = any (new.combustibles)) then
    new.capacidad_gnc_m3 := null;
  end if;
  if not (new.combustibles && array['nafta', 'gasoil']::tipo_combustible[]) then
    new.capacidad_tanque_l := null;
  end if;
  return new;
end $$;

create or replace function public.trg_carga_antes_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cap numeric; v_gnc numeric; v_rev boolean; v_mot text;
begin
  select capacidad_tanque_l, capacidad_gnc_m3 into v_cap, v_gnc
    from public.vehiculos where id = new.vehiculo_id and anulado_at is null;
  if not found then
    raise exception 'Vehículo inexistente o anulado' using errcode = 'foreign_key_violation';
  end if;
  if new.combustible = 'gnc' then
    if new.litros > v_gnc then
      new.requiere_revision := true;
      new.motivo_revision := format('GNC (%s m³) supera la capacidad de GNC del vehículo (%s m³)', new.litros, v_gnc);
    end if;
  elsif new.litros > v_cap then
    new.requiere_revision := true;
    new.motivo_revision := format('Litros (%s) superan la capacidad del tanque (%s)', new.litros, v_cap);
  end if;
  -- La lectura de odómetro valida la consistencia del km o aborta toda la operación.
  new.lectura_odometro_id := public.registrar_lectura(new.vehiculo_id, new.km, new.fecha_hora, 'combustible', new.id);
  select requiere_revision, motivo_revision into v_rev, v_mot
    from public.lecturas_odometro where id = new.lectura_odometro_id;
  if v_rev then
    new.requiere_revision := true;
    new.motivo_revision := concat_ws(' · ', new.motivo_revision, v_mot);
  end if;
  return new;
end $$;
