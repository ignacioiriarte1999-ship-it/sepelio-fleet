-- =============================================================================
-- SEPELIO FLEET V1.0 · 0005 · Documentación y novedades
-- =============================================================================

create table public.documentos (
  id            uuid primary key default gen_random_uuid(),
  vehiculo_id   uuid references public.vehiculos(id),
  chofer_id     uuid references public.choferes(id),
  tipo          tipo_documento not null,
  numero        text,
  emision       date,
  vencimiento   date,
  archivo_id    uuid references public.archivos(id),
  vigente       boolean not null default true,
  reemplaza_a   uuid references public.documentos(id),
  clasificacion clasificacion_dato not null default 'normal',
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint documentos_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint documentos_titular_ck check ((vehiculo_id is null) <> (chofer_id is null)),
  constraint documentos_fechas_ck check (emision is null or vencimiento is null or emision <= vencimiento)
);
-- Un único documento vigente por titular y tipo (salvo "otro").
create unique index documentos_vigente_vehiculo_uq on public.documentos (vehiculo_id, tipo)
  where vigente and anulado_at is null and vehiculo_id is not null and tipo <> 'otro';
create unique index documentos_vigente_chofer_uq on public.documentos (chofer_id, tipo)
  where vigente and anulado_at is null and chofer_id is not null and tipo <> 'otro';
create index documentos_vencimiento_ix on public.documentos (vencimiento) where vigente and anulado_at is null;
create index documentos_vehiculo_ix on public.documentos (vehiculo_id) where vehiculo_id is not null;
create index documentos_chofer_ix on public.documentos (chofer_id) where chofer_id is not null;
create index documentos_archivo_ix on public.documentos (archivo_id) where archivo_id is not null;
create index documentos_reemplaza_ix on public.documentos (reemplaza_a) where reemplaza_a is not null;

create table public.novedades (
  id                uuid primary key default gen_random_uuid(),
  vehiculo_id       uuid not null references public.vehiculos(id),
  chofer_id         uuid references public.choferes(id),
  tipo              tipo_novedad not null,
  severidad         severidad not null default 'media',
  estado            estado_novedad not null default 'abierta',
  fecha_hora        timestamptz not null default now(),
  km                integer check (km >= 0),
  descripcion       text not null check (length(btrim(descripcion)) > 0),
  resolucion        text,
  monto             numeric(14,2) check (monto >= 0),        -- multas / daños
  vencimiento_pago  date,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint novedades_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint novedades_resolucion_ck check (estado not in ('resuelta','cerrada') or length(btrim(coalesce(resolucion,''))) > 0)
);
create index novedades_vehiculo_ix on public.novedades (vehiculo_id, fecha_hora desc);
create index novedades_chofer_ix on public.novedades (chofer_id) where chofer_id is not null;
create index novedades_abiertas_ix on public.novedades (estado) where estado in ('abierta','en_proceso') and anulado_at is null;

create table public.novedad_historial (
  id              uuid primary key default gen_random_uuid(),
  novedad_id      uuid not null references public.novedades(id),
  estado_anterior estado_novedad,
  estado_nuevo    estado_novedad not null,
  comentario      text,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint novedad_historial_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create index novedad_historial_ix on public.novedad_historial (novedad_id, creado_at);

create table public.novedad_archivos (
  id          uuid primary key default gen_random_uuid(),
  novedad_id  uuid not null references public.novedades(id),
  archivo_id  uuid not null references public.archivos(id),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint novedad_archivos_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index novedad_archivos_uq on public.novedad_archivos (novedad_id, archivo_id) where anulado_at is null;
create index novedad_archivos_archivo_ix on public.novedad_archivos (archivo_id);
