-- =============================================================================
-- SEPELIO FLEET V1.0 · 0006 · Recordatorios y notificaciones (estructura)
-- =============================================================================
-- Solo se prepara el esquema. El motor que genera y despacha se construye en la
-- etapa de notificaciones. La deduplicación queda garantizada desde ahora por
-- índices UNIQUE (dedupe_key), de modo que correr un job dos veces no duplica.

create table public.recordatorio_reglas (
  id                  uuid primary key default gen_random_uuid(),
  nombre              text not null,
  tipo_objeto         text not null check (tipo_objeto in ('documento','plan_mantenimiento','licencia')),
  base                base_recordatorio not null,
  anticipaciones_dias integer[] not null default '{30,15,7,1,0}',
  anticipacion_km     integer check (anticipacion_km > 0),
  roles_destino       rol_usuario[] not null,
  canales             canal_notificacion[] not null default '{in_app}',
  activa              boolean not null default true,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint reglas_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint reglas_destino_ck check (cardinality(roles_destino) > 0 and cardinality(canales) > 0),
  constraint reglas_km_ck check (base = 'fecha' or anticipacion_km is not null)
);

create table public.recordatorios (
  id             uuid primary key default gen_random_uuid(),
  regla_id       uuid not null references public.recordatorio_reglas(id),
  entidad_tipo   text not null check (entidad_tipo in ('documento','plan_mantenimiento','chofer')),
  entidad_id     uuid not null,                           -- referencia polimórfica
  fecha_objetivo date,
  km_objetivo    integer check (km_objetivo >= 0),
  hito           text not null,                           -- ej. 'D-7', 'D-0', 'VENCIDO', 'KM-500'
  ciclo          integer not null default 1 check (ciclo >= 1),
  estado         estado_recordatorio not null default 'pendiente',
  dedupe_key     text not null,                           -- regla:entidad:id:hito:ciclo
  emitido_at     timestamptz,
  atendido_at    timestamptz,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint recordatorios_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint recordatorios_objetivo_ck check (fecha_objetivo is not null or km_objetivo is not null),
  constraint recordatorios_dedupe_uq unique (dedupe_key)
);
create index recordatorios_regla_ix on public.recordatorios (regla_id);
create index recordatorios_estado_ix on public.recordatorios (estado, fecha_objetivo) where anulado_at is null;
create index recordatorios_entidad_ix on public.recordatorios (entidad_tipo, entidad_id);

create table public.notificaciones (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references public.perfiles(id),
  recordatorio_id uuid references public.recordatorios(id),
  tipo            text not null,
  titulo          text not null,
  cuerpo          text,
  link            text,
  dedupe_key      text,
  leida_at        timestamptz,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint notificaciones_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint notificaciones_dedupe_uq unique (usuario_id, dedupe_key)
);
create index notificaciones_usuario_ix on public.notificaciones (usuario_id, leida_at);
create index notificaciones_recordatorio_ix on public.notificaciones (recordatorio_id) where recordatorio_id is not null;

create table public.notificacion_envios (
  id              uuid primary key default gen_random_uuid(),
  notificacion_id uuid not null references public.notificaciones(id),
  canal           canal_notificacion not null,
  destino         text not null,
  estado          estado_envio not null default 'en_cola',
  intentos        integer not null default 0 check (intentos >= 0),
  proximo_intento timestamptz not null default now(),
  id_externo      text,
  error           text,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint envios_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  -- Un mismo aviso no se envía dos veces por el mismo canal al mismo destino.
  constraint envios_idempotencia_uq unique (notificacion_id, canal, destino)
);
create index envios_cola_ix on public.notificacion_envios (proximo_intento) where estado = 'en_cola' and anulado_at is null;

create table public.preferencias_notificacion (
  id               uuid primary key default gen_random_uuid(),
  usuario_id       uuid not null references public.perfiles(id),
  canal            canal_notificacion not null,
  tipo             text not null default '*',
  habilitado       boolean not null default true,
  consentimiento_at timestamptz,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint preferencias_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint preferencias_uq unique (usuario_id, canal, tipo),
  -- WhatsApp solo con consentimiento explícito registrado.
  constraint preferencias_whatsapp_ck check (canal <> 'whatsapp' or not habilitado or consentimiento_at is not null)
);
