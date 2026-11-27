-- =============================================================================
-- SEPELIO FLEET V1.0 · 0007 · Auditoría append-only con cadena de hash
-- =============================================================================

create table public.auditoria (
  id                  bigint generated always as identity primary key,
  ocurrido_en         timestamptz not null default clock_timestamp(),
  usuario_id          uuid,                               -- null = sistema / service role
  rol                 rol_usuario,
  accion              text not null check (accion in ('INSERT','UPDATE','ANULAR')),
  tabla               text not null,
  registro_id         text not null,
  datos_antes         jsonb,
  datos_despues       jsonb,
  campos_modificados  text[],
  request_id          text,                               -- la app lo fija con set_config('app.request_id', …)
  ip                  text,
  hash_prev           text,
  hash                text not null
);
create index auditoria_registro_ix on public.auditoria (tabla, registro_id, id desc);
create index auditoria_usuario_ix on public.auditoria (usuario_id, ocurrido_en desc);
create index auditoria_fecha_ix on public.auditoria (ocurrido_en desc);

-- Trigger genérico: se engancha a cada tabla de negocio en la migración 0008.
create or replace function public.trg_auditoria() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_antes jsonb; v_despues jsonb; v_accion text; v_id text;
  v_prev text; v_hash text; v_ts timestamptz := clock_timestamp();
  v_campos text[]; v_ip text;
begin
  if tg_op = 'INSERT' then
    v_accion := 'INSERT'; v_despues := to_jsonb(new); v_id := coalesce(v_despues->>'id', v_despues->>'periodo');
  else
    v_antes := to_jsonb(old); v_despues := to_jsonb(new);
    v_id := coalesce(v_despues->>'id', v_despues->>'periodo');
    v_accion := case when (v_despues->>'anulado_at') is not null and (v_antes->>'anulado_at') is null
                     then 'ANULAR' else 'UPDATE' end;
    select array_agg(k order by k) into v_campos
      from jsonb_object_keys(v_despues) k
     where v_despues->k is distinct from v_antes->k
       and k not in ('version','actualizado_at','actualizado_por');
  end if;

  begin
    v_ip := (current_setting('request.headers', true)::jsonb) ->> 'x-forwarded-for';
  exception when others then v_ip := null;
  end;

  perform pg_advisory_xact_lock(7243001);                 -- serializa para encadenar el hash
  select hash into v_prev from public.auditoria order by id desc limit 1;
  v_hash := encode(sha256(convert_to(
      coalesce(v_prev,'') || extract(epoch from v_ts)::text || tg_table_name || v_id ||
      coalesce(v_antes::text,'') || coalesce(v_despues::text,''), 'UTF8')), 'hex');

  insert into public.auditoria (ocurrido_en, usuario_id, rol, accion, tabla, registro_id,
                                datos_antes, datos_despues, campos_modificados,
                                request_id, ip, hash_prev, hash)
  values (v_ts, auth.uid(), public.mi_rol(), v_accion, tg_table_name, v_id,
          v_antes, v_despues, v_campos,
          nullif(current_setting('app.request_id', true), ''), v_ip, v_prev, v_hash);
  return null;
end $$;

-- La auditoría es inmutable: sin UPDATE, DELETE ni TRUNCATE para nadie.
create or replace function public.trg_auditoria_inmutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'La auditoría es de solo agregado (append-only)' using errcode = 'insufficient_privilege';
end $$;

create trigger t10_auditoria_inmutable before update or delete on public.auditoria
  for each row execute function public.trg_auditoria_inmutable();
create trigger t11_auditoria_truncate before truncate on public.auditoria
  for each statement execute function public.trg_auditoria_inmutable();

-- Verifica la cadena de hash. Devuelve (true, null) si está íntegra o
-- (false, id) con la primera fila que no concuerda.
create or replace function public.verificar_cadena_auditoria()
returns table (integra boolean, primera_inconsistencia bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r record; v_prev text := null; v_calc text;
begin
  for r in select * from public.auditoria order by id loop
    v_calc := encode(sha256(convert_to(
      coalesce(r.hash_prev,'') || extract(epoch from r.ocurrido_en)::text || r.tabla || r.registro_id ||
      coalesce(r.datos_antes::text,'') || coalesce(r.datos_despues::text,''), 'UTF8')), 'hex');
    if r.hash is distinct from v_calc or r.hash_prev is distinct from v_prev then
      return query select false, r.id; return;
    end if;
    v_prev := r.hash;
  end loop;
  return query select true, null::bigint;
end $$;
