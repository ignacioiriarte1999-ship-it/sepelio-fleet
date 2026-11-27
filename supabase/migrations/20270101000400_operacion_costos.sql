-- =============================================================================
-- SEPELIO FLEET V1.0 · 0004 · Combustible, mantenimiento, gastos y distribución
-- =============================================================================
-- Principio anti doble conteo: combustible y mantenimiento tienen sus propias
-- tablas y NO se copian a "gastos". Los informes los unificarán con una vista.

create table public.cargas_combustible (
  id                  uuid primary key default gen_random_uuid(),
  vehiculo_id         uuid not null references public.vehiculos(id),
  chofer_id           uuid references public.choferes(id),
  fecha_hora          timestamptz not null,
  litros              numeric(8,2)  not null check (litros > 0),
  precio_litro        numeric(10,2) not null check (precio_litro > 0),
  importe_total       numeric(14,2) not null check (importe_total > 0),
  km                  integer not null check (km >= 0),
  tanque_lleno        boolean not null default false,
  proveedor_id        uuid references public.proveedores(id),
  medio_pago          text check (medio_pago in ('efectivo','tarjeta','cuenta_corriente','transferencia','otro')),
  nro_comprobante     text,
  archivo_id          uuid references public.archivos(id),
  lectura_odometro_id uuid unique references public.lecturas_odometro(id),
  requiere_revision   boolean not null default false,
  motivo_revision     text,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint cargas_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  -- importe ≈ litros × precio (margen del 1 % o $1, lo que sea mayor)
  constraint cargas_importe_ck check (abs(importe_total - litros * precio_litro) <= greatest(1, importe_total * 0.01))
);
create unique index cargas_duplicado_uq on public.cargas_combustible
  (vehiculo_id, fecha_hora, coalesce(nro_comprobante, '')) where anulado_at is null;
create index cargas_vehiculo_fecha_ix on public.cargas_combustible (vehiculo_id, fecha_hora desc);
create index cargas_chofer_ix on public.cargas_combustible (chofer_id) where chofer_id is not null;
create index cargas_proveedor_ix on public.cargas_combustible (proveedor_id) where proveedor_id is not null;
create index cargas_archivo_ix on public.cargas_combustible (archivo_id) where archivo_id is not null;
create index cargas_revision_ix on public.cargas_combustible (vehiculo_id) where requiere_revision and anulado_at is null;

-- ---- mantenimiento ---------------------------------------------------------
create table public.planes_mantenimiento (
  id            uuid primary key default gen_random_uuid(),
  vehiculo_id   uuid references public.vehiculos(id),
  tipo_vehiculo tipo_vehiculo,
  tarea         text not null check (length(btrim(tarea)) > 0),
  intervalo_km  integer check (intervalo_km > 0),
  intervalo_dias integer check (intervalo_dias > 0),
  activo        boolean not null default true,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint planes_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint planes_alcance_ck check (vehiculo_id is not null or tipo_vehiculo is not null),
  constraint planes_intervalo_ck check (intervalo_km is not null or intervalo_dias is not null)
);
create index planes_vehiculo_ix on public.planes_mantenimiento (vehiculo_id) where vehiculo_id is not null;

create table public.ordenes_mantenimiento (
  id              uuid primary key default gen_random_uuid(),
  vehiculo_id     uuid not null references public.vehiculos(id),
  plan_id         uuid references public.planes_mantenimiento(id),
  tipo            tipo_mantenimiento not null,
  estado          estado_orden not null default 'abierta',
  proveedor_id    uuid references public.proveedores(id),
  fecha_ingreso   date not null,
  fecha_egreso    date,
  km              integer check (km >= 0),
  descripcion     text not null check (length(btrim(descripcion)) > 0),
  costo_mano_obra numeric(14,2) not null default 0 check (costo_mano_obra >= 0),
  costo_repuestos numeric(14,2) not null default 0 check (costo_repuestos >= 0),
  total           numeric(14,2) generated always as (costo_mano_obra + costo_repuestos) stored,
  archivo_id      uuid references public.archivos(id),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint ordenes_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint ordenes_fechas_ck check (fecha_egreso is null or fecha_egreso >= fecha_ingreso),
  constraint ordenes_cerrada_ck check (estado <> 'cerrada' or fecha_egreso is not null)
);
create index ordenes_vehiculo_ix on public.ordenes_mantenimiento (vehiculo_id, fecha_ingreso desc);
create index ordenes_abiertas_ix on public.ordenes_mantenimiento (vehiculo_id) where estado in ('abierta','en_taller') and anulado_at is null;
create index ordenes_proveedor_ix on public.ordenes_mantenimiento (proveedor_id) where proveedor_id is not null;
create index ordenes_archivo_ix on public.ordenes_mantenimiento (archivo_id) where archivo_id is not null;
create index ordenes_plan_ix on public.ordenes_mantenimiento (plan_id) where plan_id is not null;

create table public.orden_items (
  id              uuid primary key default gen_random_uuid(),
  orden_id        uuid not null references public.ordenes_mantenimiento(id),
  concepto        text not null check (length(btrim(concepto)) > 0),
  cantidad        numeric(10,2) not null check (cantidad > 0),
  precio_unitario numeric(14,2) not null check (precio_unitario >= 0),
  subtotal        numeric(14,2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint orden_items_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create index orden_items_orden_ix on public.orden_items (orden_id);

-- ---- gastos: generales vs directos -----------------------------------------
--   general  → costo compartido de la empresa (se distribuye entre vehículos)
--   directo  → imputado a un vehículo y/o a un servicio fúnebre (etapa 2)
create table public.gastos (
  id               uuid primary key default gen_random_uuid(),
  tipo_gasto       tipo_gasto not null,
  categoria_id     uuid not null references public.categorias_gasto(id),
  fecha            date not null,
  importe          numeric(14,2) not null check (importe > 0),
  descripcion      text not null check (length(btrim(descripcion)) > 0),
  proveedor_id     uuid references public.proveedores(id),
  nro_comprobante  text,
  archivo_id       uuid references public.archivos(id),
  vehiculo_id      uuid references public.vehiculos(id),
  servicio_id      uuid,                                   -- ETAPA 2: FK a servicios_funebres(id)
  estado_aprobacion estado_aprobacion not null default 'pendiente',
  aprobado_por     uuid references public.perfiles(id),
  aprobado_at      timestamptz,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint gastos_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  -- general ⇒ sin imputación directa; directo ⇒ vehículo y/o servicio obligatorio.
  constraint gastos_imputacion_ck check ((tipo_gasto = 'general') = (vehiculo_id is null and servicio_id is null)),
  constraint gastos_aprobacion_ck check (estado_aprobacion <> 'aprobado' or (aprobado_por is not null and aprobado_at is not null))
);
create index gastos_fecha_ix on public.gastos (fecha desc);
create index gastos_vehiculo_ix on public.gastos (vehiculo_id) where vehiculo_id is not null;
create index gastos_servicio_ix on public.gastos (servicio_id) where servicio_id is not null;
create index gastos_categoria_ix on public.gastos (categoria_id);
create index gastos_pendientes_ix on public.gastos (estado_aprobacion) where estado_aprobacion = 'pendiente' and anulado_at is null;
create index gastos_archivo_ix on public.gastos (archivo_id) where archivo_id is not null;
create index gastos_proveedor_ix on public.gastos (proveedor_id) where proveedor_id is not null;

-- Distribución de un gasto general entre vehículos.
create table public.distribuciones_costo (
  id             uuid primary key default gen_random_uuid(),
  gasto_id       uuid not null references public.gastos(id),
  criterio       criterio_distribucion not null,
  periodo_desde  date not null,
  periodo_hasta  date not null,
  confirmada_at  timestamptz,
  confirmada_por uuid references public.perfiles(id),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint distribuciones_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint distribuciones_periodo_ck check (periodo_desde <= periodo_hasta)
);
create unique index distribuciones_gasto_uq on public.distribuciones_costo (gasto_id) where anulado_at is null;

create table public.distribucion_costo_items (
  id              uuid primary key default gen_random_uuid(),
  distribucion_id uuid not null references public.distribuciones_costo(id),
  vehiculo_id     uuid not null references public.vehiculos(id),
  porcentaje      numeric(7,4) not null check (porcentaje >= 0 and porcentaje <= 100),
  importe         numeric(14,2) not null check (importe >= 0),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint dist_items_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index dist_items_uq on public.distribucion_costo_items (distribucion_id, vehiculo_id) where anulado_at is null;
create index dist_items_vehiculo_ix on public.distribucion_costo_items (vehiculo_id);
