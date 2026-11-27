-- =============================================================================
-- SEPELIO FLEET V1.0 · 0003 · Flota: vehículos, odómetro, choferes, asignaciones
-- =============================================================================

create table public.vehiculos (
  id                 uuid primary key default gen_random_uuid(),
  patente            text not null check (patente ~ '^([A-Z]{3}[0-9]{3}|[A-Z]{2}[0-9]{3}[A-Z]{2})$'),
  tipo               tipo_vehiculo not null,
  marca              text not null,
  modelo             text not null,
  anio               smallint check (anio between 1950 and 2100),
  vin                text,
  nro_motor          text,
  combustible        tipo_combustible not null,
  capacidad_tanque_l numeric(6,2) not null check (capacidad_tanque_l > 0),
  estado             estado_vehiculo not null default 'activo',
  fecha_alta         date not null default current_date,
  fecha_baja         date,
  -- Caché del último km válido. Solo se modifica desde lecturas_odometro (ver 0008).
  km_actual          integer not null default 0 check (km_actual >= 0),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint vehiculos_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint vehiculos_baja_ck check ((estado = 'baja') = (fecha_baja is not null)),
  constraint vehiculos_baja_fecha_ck check (fecha_baja is null or fecha_baja >= fecha_alta)
);
create unique index vehiculos_patente_uq on public.vehiculos (patente) where anulado_at is null;
create unique index vehiculos_vin_uq on public.vehiculos (vin) where vin is not null and anulado_at is null;
create index vehiculos_estado_ix on public.vehiculos (estado) where anulado_at is null;

-- Libro de lecturas de odómetro: única fuente de verdad del kilometraje.
create table public.lecturas_odometro (
  id               uuid primary key default gen_random_uuid(),
  vehiculo_id      uuid not null references public.vehiculos(id),
  km               integer not null check (km >= 0),
  fecha_hora       timestamptz not null,
  origen           origen_lectura not null,
  origen_id        uuid,                                   -- id de la carga/orden/asignación/novedad
  requiere_revision boolean not null default false,
  motivo_revision  text,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint lecturas_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint lecturas_origen_ck check (origen = 'manual' or origen_id is not null)
);
create index lecturas_vehiculo_fecha_ix on public.lecturas_odometro (vehiculo_id, fecha_hora desc)
  where anulado_at is null;
create index lecturas_origen_ix on public.lecturas_odometro (origen_id) where origen_id is not null;
create index lecturas_revision_ix on public.lecturas_odometro (vehiculo_id) where requiere_revision and anulado_at is null;

-- ---- choferes (datos operativos) y datos personales separados --------------
create table public.choferes (
  id                  uuid primary key default gen_random_uuid(),
  perfil_id           uuid unique references public.perfiles(id),   -- null si no tiene usuario
  legajo              text,
  nombre              text not null,
  apellido            text not null,
  estado              estado_chofer not null default 'activo',
  fecha_ingreso       date,
  licencia_categoria  text,
  licencia_numero     text,
  licencia_vencimiento date,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint choferes_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index choferes_legajo_uq on public.choferes (legajo) where legajo is not null and anulado_at is null;
create index choferes_estado_ix on public.choferes (estado) where anulado_at is null;
create index choferes_licencia_venc_ix on public.choferes (licencia_vencimiento) where anulado_at is null;

-- Datos personales (Ley 25.326): tabla aparte para restringir su lectura vía RLS.
create table public.choferes_datos_personales (
  id               uuid primary key default gen_random_uuid(),
  chofer_id        uuid not null unique references public.choferes(id),
  dni              text check (dni ~ '^[0-9]{7,8}$'),
  cuil             text check (cuil ~ '^[0-9]{11}$'),
  domicilio        text,
  telefono         text,
  fecha_nacimiento date check (fecha_nacimiento is null or fecha_nacimiento < current_date),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint choferes_dp_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index choferes_dp_dni_uq on public.choferes_datos_personales (dni) where dni is not null and anulado_at is null;

-- Funciones que dependen de choferes (usadas por RLS).
create or replace function public.mi_chofer_id() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from public.choferes c
  join public.perfiles p on p.id = c.perfil_id
  where p.id = auth.uid() and p.activo and p.rol = 'chofer' and p.anulado_at is null
    and c.anulado_at is null
  limit 1
$$;

-- ---- asignaciones ----------------------------------------------------------
create table public.asignaciones (
  id                  uuid primary key default gen_random_uuid(),
  vehiculo_id         uuid not null references public.vehiculos(id),
  chofer_id           uuid not null references public.choferes(id),
  tipo                tipo_asignacion not null,
  inicio              timestamptz not null,
  fin                 timestamptz,
  km_inicio           integer check (km_inicio >= 0),
  km_fin              integer check (km_fin >= 0),
  estado              estado_asignacion not null default 'programada',
  referencia_servicio text,           -- texto libre en V1
  servicio_id         uuid,           -- ETAPA 2: se agregará FK a servicios_funebres(id)
  observaciones       text,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint asignaciones_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint asignaciones_fechas_ck check (fin is null or fin > inicio),
  constraint asignaciones_km_ck check (km_fin is null or (km_inicio is not null and km_fin >= km_inicio)),
  constraint asignaciones_en_curso_ck check (estado <> 'en_curso' or km_inicio is not null),
  constraint asignaciones_cerrada_ck check (estado <> 'cerrada' or (fin is not null and km_inicio is not null and km_fin is not null)),
  -- Un vehículo no puede estar en dos asignaciones superpuestas (se ignoran las canceladas).
  constraint asignaciones_vehiculo_sin_solape EXCLUDE USING gist (
    vehiculo_id WITH =, tstzrange(inicio, fin, '[)') WITH &&
  ) WHERE (estado <> 'cancelada' and anulado_at is null),
  -- Un chofer no puede conducir dos vehículos a la vez. La asignación "permanente"
  -- es una custodia de largo plazo, no un turno de conducción: no entra en esta regla.
  constraint asignaciones_chofer_sin_solape EXCLUDE USING gist (
    chofer_id WITH =, tstzrange(inicio, fin, '[)') WITH &&
  ) WHERE (estado <> 'cancelada' and anulado_at is null and tipo <> 'permanente')
);
create index asignaciones_vehiculo_ix on public.asignaciones (vehiculo_id, inicio desc);
create index asignaciones_chofer_ix on public.asignaciones (chofer_id, inicio desc);
create index asignaciones_vigentes_ix on public.asignaciones (estado) where estado in ('programada','en_curso') and anulado_at is null;
create index asignaciones_servicio_ix on public.asignaciones (servicio_id) where servicio_id is not null;

-- Vehículo que el chofer logueado tiene asignado (programada o en curso).
create or replace function public.chofer_ve_vehiculo(p_vehiculo uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.asignaciones a
    where a.vehiculo_id = p_vehiculo and a.chofer_id = public.mi_chofer_id()
      and a.estado in ('programada','en_curso') and a.anulado_at is null)
$$;

-- Vehículo que el chofer logueado está operando ahora (asignación en curso).
create or replace function public.chofer_opera_vehiculo(p_vehiculo uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.asignaciones a
    where a.vehiculo_id = p_vehiculo and a.chofer_id = public.mi_chofer_id()
      and a.estado = 'en_curso' and a.anulado_at is null)
$$;
