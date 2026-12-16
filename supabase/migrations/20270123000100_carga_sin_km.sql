-- =============================================================================
-- SEPELIO FLEET · Una carga de combustible puede no traer kilometraje
-- =============================================================================
-- Hasta ahora toda carga exigía odómetro: el trigger registraba la lectura sin preguntar y
-- lecturas_odometro.km es not null, así que una carga sin kilómetros era imposible. Para el día a
-- día tiene sentido pedirlo; pero cuando el número no se tiene —la playa no lo anotó, el ticket
-- viejo no lo trae, el chofer cargó de apuro— la única salida era inventarlo o perder la carga.
-- Inventar un odómetro es peor que no tenerlo: ensucia la serie del vehículo, que es la que decide
-- los mantenimientos por kilómetro. Y perder la carga es perder un gasto real.
--
-- Desde acá el kilometraje es opcional. Sin él, la carga se registra igual y no se crea ninguna
-- lectura: el odómetro del vehículo no se mueve ni se ensucia, y queda constancia de que esa carga
-- no lo informó. Con él, todo funciona exactamente como antes.

-- ---- 1. La columna deja de ser obligatoria ---------------------------------------------------
alter table public.cargas_combustible alter column km drop not null;

-- ---- 2. El trigger solo registra lectura si hay kilometraje ----------------------------------
create or replace function public.trg_carga_antes_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cap numeric; v_rev boolean; v_mot text;
begin
  select capacidad_tanque_l into v_cap from public.vehiculos where id = new.vehiculo_id and anulado_at is null;
  if not found then
    raise exception 'Vehículo inexistente o anulado' using errcode = 'foreign_key_violation';
  end if;
  if new.litros > v_cap then
    new.requiere_revision := true;
    new.motivo_revision := format('Litros (%s) superan la capacidad del tanque (%s)', new.litros, v_cap);
  end if;
  -- Sin kilometraje no hay nada que validar ni que registrar: la carga entra sola.
  if new.km is not null then
    -- La lectura de odómetro valida la consistencia del km o aborta toda la operación.
    new.lectura_odometro_id := public.registrar_lectura(new.vehiculo_id, new.km, new.fecha_hora, 'combustible', new.id);
    select requiere_revision, motivo_revision into v_rev, v_mot
      from public.lecturas_odometro where id = new.lectura_odometro_id;
    if v_rev then
      new.requiere_revision := true;
      new.motivo_revision := concat_ws(' · ', new.motivo_revision, v_mot);
    end if;
  end if;
  return new;
end $$;

-- ---- 3. El rendimiento tiene que seguir diciendo la verdad -------------------------------------
-- La vista medía el tramo entre dos tanques llenos comparando el par (fecha_hora, km). Con un km
-- nulo esa comparación da NULL, así que la carga quedaba fuera de la suma de litros: el vehículo
-- figuraría consumiendo menos de lo que consumió y el km/l saldría mejor de lo real. Una carga sin
-- odómetro no puede ser extremo de un tramo —no se sabe dónde estaba—, pero sus litros se quemaron
-- igual y tienen que contar. Se ubica por fecha, que es lo único que de ella se sabe con certeza.
create or replace view public.v_rendimiento_combustible with (security_invoker = true) as
with llenas as (
  select id, vehiculo_id, fecha_hora, km, combustible
    from public.cargas_combustible
   where tanque_lleno and anulado_at is null and km is not null
)
select f.id as carga_id, f.vehiculo_id, f.fecha_hora,
       p.km as km_desde, f.km as km_hasta, (f.km - p.km) as km_recorridos,
       t.litros, t.importe,
       case when t.litros > 0 and f.km > p.km then round((f.km - p.km)::numeric / t.litros, 2) end as km_por_litro,
       case when f.km > p.km then round(t.importe / (f.km - p.km), 2) end as combustible_por_km,
       f.combustible
  from llenas f
  join lateral (select l.km, l.fecha_hora from llenas l
                 where l.vehiculo_id = f.vehiculo_id and l.combustible = f.combustible and (l.fecha_hora, l.km) < (f.fecha_hora, f.km)
                 order by l.fecha_hora desc, l.km desc limit 1) p on true
  join lateral (select sum(c.litros) as litros, sum(c.importe_total) as importe
                  from public.cargas_combustible c
                 where c.vehiculo_id = f.vehiculo_id and c.combustible = f.combustible and c.anulado_at is null
                   and (
                     (c.km is not null
                       and (c.fecha_hora, c.km) >  (p.fecha_hora, p.km)
                       and (c.fecha_hora, c.km) <= (f.fecha_hora, f.km))
                     or
                     (c.km is null
                       and c.fecha_hora >  p.fecha_hora
                       and c.fecha_hora <= f.fecha_hora)
                   )) t on true;

revoke all on public.v_rendimiento_combustible from anon, authenticated;
grant select on public.v_rendimiento_combustible to authenticated, service_role;
