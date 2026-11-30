-- Los avisos de vencimiento muestran los días que FALTAN de verdad, no el hito de la regla.
-- Antes, si la regla avisa a 30 días y el documento ya vencía en 20, el aviso decía «vence en 30 días (20/12)»:
-- el hito (D-30) es solo la etapa que disparó el aviso. Ahora se cuenta desde hoy (hora argentina) hasta la fecha.
-- Pasan de «immutable» a «stable» porque dependen de la fecha de hoy.

create or replace function public.texto_hito(p_hito text, p_fecha date, p_km integer) returns text
language sql stable set search_path = public, pg_temp as $$
  select case
    when p_hito = 'VENCIDO' then 'venció el ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito like 'D-%' and (p_fecha - public.hoy_ar()) < 0 then 'venció el ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito like 'D-%' and (p_fecha - public.hoy_ar()) = 0 then 'vence hoy'
    when p_hito like 'D-%' and (p_fecha - public.hoy_ar()) = 1 then 'vence mañana (' || to_char(p_fecha, 'DD/MM/YYYY') || ')'
    when p_hito like 'D-%' then 'vence en ' || (p_fecha - public.hoy_ar()) || ' días (' || to_char(p_fecha, 'DD/MM/YYYY') || ')'
    when p_hito = 'KM-VENCIDO' then 'superó el kilometraje programado (' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km)'
    when p_hito like 'KM-%' then 'se acerca al kilometraje programado (' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km)'
    else p_hito end
$$;

create or replace function public.texto_hito_largo(p_hito text, p_fecha date, p_km integer) returns text
language sql stable set search_path = public, pg_temp as $$
  select case
    when p_hito = 'VENCIDO' then 'venció el ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito like 'D-%' and (p_fecha - public.hoy_ar()) < 0 then 'venció el ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito like 'D-%' and (p_fecha - public.hoy_ar()) = 0 then 'vence hoy'
    when p_hito like 'D-%' and (p_fecha - public.hoy_ar()) = 1 then 'vence mañana, ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito like 'D-%' then 'vence el ' || to_char(p_fecha, 'DD/MM/YYYY') || ' (faltan ' || (p_fecha - public.hoy_ar()) || ' días)'
    when p_hito = 'KM-VENCIDO' then 'superó el kilometraje programado de ' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km'
    when p_hito like 'KM-%' then 'está por llegar al kilometraje programado de ' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km'
    else p_hito end
$$;
