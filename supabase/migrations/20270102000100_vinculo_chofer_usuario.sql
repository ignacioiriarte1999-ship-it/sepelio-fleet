-- =============================================================================
-- SEPELIO FLEET V1.0 · 0011 · Solo un admin vincula un chofer con un usuario
-- =============================================================================
-- Evita que un operador (que puede editar choferes) reasigne la identidad de un
-- usuario con rol "chofer" a otra ficha y herede sus datos. Sin sesión de usuario
-- (SQL Editor / service role) se permite, igual que otros guardias de rol.
create or replace function public.trg_chofer_vinculo_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (tg_op = 'INSERT' and new.perfil_id is not null)
     or (tg_op = 'UPDATE' and new.perfil_id is distinct from old.perfil_id) then
    if auth.uid() is not null and not public.es_rol('admin') then
      raise exception 'Solo un admin puede vincular un chofer con un usuario' using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end $$;

create trigger t30_vinculo before insert or update on public.choferes
  for each row execute function public.trg_chofer_vinculo_guard();

-- Las funciones nuevas NO deben ser invocables por RPC. El PUBLIC por defecto de Postgres solo se
-- quita con ALTER DEFAULT PRIVILEGES sin "in schema" (la variante por esquema de 0009 no lo alcanza).
revoke all on function public.trg_chofer_vinculo_guard() from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
