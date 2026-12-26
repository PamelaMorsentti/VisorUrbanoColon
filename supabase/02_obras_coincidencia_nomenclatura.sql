-- ═══════════════════════════════════════════════════════════════════════════════
-- Obras ↔ parcelas: tolera nomenclaturas de la planilla de obras sin sección.
-- En muchas obras faltan los 3 dígitos de sección/grupo (posiciones 7-9):
--   catastro 0100011010480379--002--   →   obra 0100010000480379--002--
-- Coincidencia exacta primero; si no, aproximada (sin esos dígitos) y solo cuando
-- identifica a UNA sola parcela del catastro. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

drop function if exists public.obras_de_parcela(text);

create function public.obras_de_parcela(p_ncp text)
returns table (legajo text, expediente text, fecha_visado date, tipo text, destino_uso text,
               propietario text, profesional text, constructor text, ubicacion text, m2_total numeric,
               coincidencia text)
language plpgsql security definer set search_path = '' as $$
declare
  r text := coalesce(public.mi_rol(), '');
  k1 text := left(p_ncp, 6) || substr(p_ncp, 10);   -- sin sección/grupo
  k2 text := left(p_ncp, 6) || substr(p_ncp, 13);   -- solo manzana y parcela
  u1 boolean;
  u2 boolean;
begin
  if r not in ('admin', 'agente', 'profesional') then
    raise exception 'Sin permiso para consultar obras' using errcode = '42501';
  end if;
  if r in ('admin', 'agente') then
    insert into privado.consultas_log (user_id, email, tipo, clave)
      values (auth.uid(), auth.jwt() ->> 'email', 'obras_de_parcela', p_ncp);
  end if;

  select count(*) = 1 into u1 from privado.parcela_titular t
    where left(t.ncp, 6) || substr(t.ncp, 10) = k1;
  select count(*) = 1 into u2 from privado.parcela_titular t
    where left(t.ncp, 6) || substr(t.ncp, 13) = k2;

  return query
    select o.legajo_canonico, o.expediente, o.fecha_visado, o.tipo, o.destino_uso,
           case when r in ('admin', 'agente') then o.propietario end,
           o.profesional_proyecto, o.constructor, o.raw_ubicacion, o.m2_total,
           case when coalesce(o.ncp_formatted, o.ncp) = p_ncp or o.ncp = p_ncp then 'exacta' else 'aproximada' end
    from core.obras o
    where o.ncp_formatted = p_ncp
       or o.ncp = p_ncp
       or (u1 and substr(o.ncp_formatted, 7, 3) = '000'
              and left(o.ncp_formatted, 6) || substr(o.ncp_formatted, 10) = k1)
       or (u2 and substr(o.ncp_formatted, 7, 6) = '000000'
              and left(o.ncp_formatted, 6) || substr(o.ncp_formatted, 13) = k2)
    order by o.fecha_visado desc nulls last;
end $$;

revoke execute on function public.obras_de_parcela(text) from public, anon;
grant execute on function public.obras_de_parcela(text) to authenticated;

-- Control: cuántas obras quedan asociadas a una parcela (exacta o aproximada).
select count(*) as obras_con_ncp,
       count(*) filter (where exists (
         select 1 from privado.parcela_titular t
         where t.ncp = o.ncp_formatted
            or (substr(o.ncp_formatted, 7, 3) = '000'
                and left(t.ncp, 6) || substr(t.ncp, 10) = left(o.ncp_formatted, 6) || substr(o.ncp_formatted, 10))
            or (substr(o.ncp_formatted, 7, 6) = '000000'
                and left(t.ncp, 6) || substr(t.ncp, 13) = left(o.ncp_formatted, 6) || substr(o.ncp_formatted, 13))
       )) as asociadas
from core.obras o where o.ncp_formatted is not null;
