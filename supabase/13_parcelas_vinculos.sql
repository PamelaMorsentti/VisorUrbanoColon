-- ==========================================================================
-- 13 — Actualización de parcelas: vínculos de cada nomenclatura
--
-- Antes de reemplazar la capa de parcelas, la pantalla "Actualizar parcelas"
-- pregunta qué datos guardados quedarían sin parcela (titulares y obras) si
-- se dan de baja o cambian de nomenclatura. Solo el administrador.
-- Devuelve conteos, nunca nombres. Se puede correr más de una vez.
-- ==========================================================================

create or replace function public.parcelas_vinculos(p_ncps text[])
returns table (ncp text, titulares int, obras int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede consultar los vínculos de parcelas';
  end if;
  return query
    select n.ncp,
           (select count(*)::int from privado.parcela_titular t where t.ncp = n.ncp),
           (select count(*)::int from core.obras_parcelas p where p.ncp = n.ncp)
    from unnest(p_ncps) as n(ncp);
end $$;

revoke execute on function public.parcelas_vinculos(text[]) from public, anon;
grant execute on function public.parcelas_vinculos(text[]) to authenticated;

select 'listo: la pantalla Actualizar parcelas ya puede revisar titulares y obras' as resultado;
