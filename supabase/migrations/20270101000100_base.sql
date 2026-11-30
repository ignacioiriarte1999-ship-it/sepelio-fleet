-- =============================================================================
-- SEPELIO FLEET V1.0 · 0001 · Base: extensiones, tipos enumerados y funciones comunes
-- =============================================================================
-- Convenciones de TODO el esquema:
--   * Claves primarias uuid. Claves foráneas SIEMPRE "restrict" (nunca cascade).
--   * Ningún registro se elimina físicamente: se ANULA (anulado_at + motivo).
--   * Toda tabla de negocio lleva columnas de sello: creado_*, actualizado_*,
--     version, anulado_*, motivo_anulacion (las completa el trigger t10_sello).
-- =============================================================================

-- Restricciones de exclusión (asignaciones). Se instala en el esquema «extensions» (el estándar de Supabase) para que sus
-- funciones no queden en «public» ni expuestas por la API.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

-- ---- Tipos enumerados -------------------------------------------------------
create type rol_usuario        as enum ('admin','gerente','operador','chofer','consulta');
create type tipo_vehiculo      as enum ('funebre','traslado','camioneta','administrativo');
create type estado_vehiculo    as enum ('activo','en_taller','fuera_de_servicio','baja');
create type tipo_combustible   as enum ('nafta','gasoil','gnc');
create type estado_chofer      as enum ('activo','suspendido','baja');
create type tipo_asignacion    as enum ('servicio','permanente','traslado','administrativo');
create type estado_asignacion  as enum ('programada','en_curso','cerrada','cancelada');
create type origen_lectura     as enum ('combustible','mantenimiento','asignacion','novedad','manual');
create type tipo_mantenimiento as enum ('preventivo','correctivo');
create type estado_orden       as enum ('abierta','en_taller','cerrada','cancelada');
create type tipo_gasto         as enum ('general','directo');
create type estado_aprobacion  as enum ('pendiente','aprobado','rechazado');
create type tipo_proveedor     as enum ('taller','estacion','aseguradora','gestoria','otro');
create type tipo_documento     as enum ('seguro','rto','cedula_verde','habilitacion','patente',
                                        'licencia_conducir','libreta_sanitaria','otro');
create type tipo_novedad       as enum ('falla','siniestro','multa','incidente','observacion');
create type severidad          as enum ('baja','media','alta','critica');
create type estado_novedad     as enum ('abierta','en_proceso','resuelta','cerrada');
create type canal_notificacion as enum ('in_app','email','whatsapp');
create type estado_envio       as enum ('en_cola','enviado','entregado','fallido');
create type estado_recordatorio as enum ('pendiente','emitido','atendido','cancelado');
create type base_recordatorio  as enum ('fecha','km','ambos');
create type criterio_distribucion as enum ('partes_iguales','por_km','manual');
create type clasificacion_dato as enum ('normal','sensible');

-- ---- Funciones genéricas de triggers ---------------------------------------

-- Sella autoría, versión y anulación. Fuerza que el cliente no pueda falsificar
-- creado_por / actualizado_por / anulado_por ni reabrir un registro anulado.
create or replace function public.trg_sello() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if new.anulado_at is not null or new.motivo_anulacion is not null then
      raise exception 'No se puede crear un registro ya anulado' using errcode = 'check_violation';
    end if;
    new.creado_at := now();        new.creado_por := v_uid;
    new.actualizado_at := now();   new.actualizado_por := v_uid;
    new.version := 1;
    new.anulado_por := null;
  else
    if old.anulado_at is not null then
      raise exception 'El registro está anulado y es inmutable (%.%)', tg_table_name, old.id
        using errcode = 'restrict_violation';
    end if;
    new.creado_at := old.creado_at;  new.creado_por := old.creado_por;
    new.actualizado_at := now();     new.actualizado_por := v_uid;
    new.version := old.version + 1;
    -- La anulación se pide informando motivo_anulacion; el sello completa el resto.
    if new.motivo_anulacion is not null then
      if length(btrim(new.motivo_anulacion)) < 5 then
        raise exception 'La anulación requiere un motivo de al menos 5 caracteres' using errcode = 'check_violation';
      end if;
      new.anulado_at := now();
      new.anulado_por := v_uid;
    else
      new.anulado_at := null;
      new.anulado_por := null;
    end if;
  end if;
  return new;
end $$;

-- Bloquea DELETE físico (la regla "no se borra nada" vive en la base de datos).
create or replace function public.trg_bloquear_delete() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'Eliminación física no permitida en %: use la anulación con motivo', tg_table_name
    using errcode = 'insufficient_privilege';
end $$;

create or replace function public.trg_bloquear_truncate() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'TRUNCATE no permitido en %', tg_table_name using errcode = 'insufficient_privilege';
end $$;

-- Impide modificar ciertas columnas (se pasan como argumentos del trigger).
-- Para corregir un dato inmutable: anular el registro y cargar uno nuevo.
create or replace function public.trg_inmutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare c text;
begin
  foreach c in array tg_argv loop
    if to_jsonb(new) -> c is distinct from to_jsonb(old) -> c then
      raise exception 'La columna %.% es inmutable: anule el registro y cargue uno nuevo', tg_table_name, c
        using errcode = 'restrict_violation';
    end if;
  end loop;
  return new;
end $$;

-- Fin del día (hora Argentina) de una fecha, acotado a "ahora".
create or replace function public.fin_de_dia(p_fecha date) returns timestamptz
language sql stable set search_path = public, pg_temp as $$
  select least(now(), ((p_fecha + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires') - interval '1 second')
$$;
