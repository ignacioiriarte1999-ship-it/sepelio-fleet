-- =============================================================================
-- SEPELIO FLEET V1.0 · 0002 · Identidad, configuración, catálogos y archivos
-- =============================================================================

-- ---- perfiles: 1 a 1 con auth.users ----------------------------------------
create table public.perfiles (
  id                 uuid primary key references auth.users(id) on delete restrict,
  email              text not null,
  nombre             text,
  apellido           text,
  telefono_whatsapp  text check (telefono_whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  rol                rol_usuario not null default 'consulta',   -- mínimo privilegio por defecto
  activo             boolean not null default false,            -- un admin debe activar la cuenta
  mfa_habilitado     boolean not null default false,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint perfiles_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index perfiles_email_uq on public.perfiles (lower(email));

-- Crea el perfil (inactivo, rol "consulta") cuando Supabase Auth da de alta un usuario.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.perfiles (id, email) values (new.id, coalesce(new.email, new.id::text))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---- Funciones de autorización (usadas por RLS) ----------------------------
create or replace function public.mi_rol() returns rol_usuario
language sql stable security definer set search_path = public, pg_temp as $$
  select p.rol from public.perfiles p
  where p.id = auth.uid() and p.activo and p.anulado_at is null
$$;

create or replace function public.es_rol(variadic p_roles text[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.mi_rol()::text = any (p_roles), false)
$$;

-- ---- configuración ---------------------------------------------------------
create table public.configuracion (
  id          uuid primary key default gen_random_uuid(),
  clave       text not null unique,
  valor       jsonb not null,
  descripcion text,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint configuracion_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);

-- Parámetros por defecto (NO son datos de negocio; el admin los ajusta).
insert into public.configuracion (clave, valor, descripcion) values
  ('max_km_por_dia', '1500', 'Salto de km/día a partir del cual una lectura queda marcada para revisión'),
  ('tolerancia_importe_combustible', '0.01', 'Tolerancia relativa entre litros × precio y el importe total');

-- ---- proveedores -----------------------------------------------------------
create table public.proveedores (
  id           uuid primary key default gen_random_uuid(),
  razon_social text not null check (length(btrim(razon_social)) > 0),
  cuit         text check (cuit ~ '^[0-9]{11}$'),
  tipo         tipo_proveedor not null default 'otro',
  contacto     text,
  telefono     text,
  email        text,
  activo       boolean not null default true,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint proveedores_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index proveedores_cuit_uq on public.proveedores (cuit) where cuit is not null and anulado_at is null;

-- ---- períodos contables (cierre mensual) -----------------------------------
create table public.periodos_contables (
  periodo        date primary key check (periodo = date_trunc('month', periodo)::date),
  estado         text not null default 'abierto' check (estado in ('abierto','cerrado')),
  cerrado_at     timestamptz,
  cerrado_por    uuid references public.perfiles(id),
  motivo         text,                               -- obligatorio al reabrir
  actualizado_at timestamptz not null default now(),
  check ((estado = 'cerrado') = (cerrado_at is not null))
);

-- ---- categorías de gasto ---------------------------------------------------
create table public.categorias_gasto (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null check (length(btrim(nombre)) > 0),
  tipo_default tipo_gasto not null,
  activo       boolean not null default true,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint categorias_gasto_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null))
);
create unique index categorias_gasto_nombre_uq on public.categorias_gasto (lower(nombre)) where anulado_at is null;

-- Catálogo inicial (editable por el admin).
insert into public.categorias_gasto (nombre, tipo_default) values
  ('Peaje','directo'), ('Lavado','directo'), ('Patente y tasas','directo'),
  ('Seguro','directo'), ('Multa','directo'),
  ('Alquiler y servicios del predio','general'), ('Administración','general'), ('Otros','general');

-- ---- archivos: metadatos de los objetos guardados en Storage ---------------
create table public.archivos (
  id              uuid primary key default gen_random_uuid(),
  bucket          text not null check (bucket in ('documentos','comprobantes')),
  path            text not null,
  nombre_original text,
  mime            text not null check (mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  bytes           bigint not null check (bytes > 0 and bytes <= 10485760),
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  clasificacion   clasificacion_dato not null default 'normal',
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint archivos_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  unique (bucket, path)
);
