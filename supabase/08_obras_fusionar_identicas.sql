-- ═══════════════════════════════════════════════════════════════════════════════
-- Fusión en bloque de copias idénticas (solo admin).
-- Un grupo de posibles duplicados es "idéntico" si todas sus obras tienen igual legajo,
-- fecha, ubicación, nomenclatura, tipo, destino, m² y expediente, y no tienen propietarios,
-- profesionales o constructores distintos entre sí.
-- Se conserva la copia con más información (propietario, punto, correcciones, planilla
-- original); las otras se borran con respaldo, igual que en la fusión manual.
-- Requiere 07. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

create or replace function privado.obras_grupos_identicos()
returns table (clave text, conservar uuid, borrar uuid[])
language sql stable set search_path = '' as $$
  with g as (
    select d.clave, array(select (e ->> 'id')::uuid from jsonb_array_elements(d.obras) e) as ids
    from privado.obras_duplicados_calc(1000) d
  ),
  identicos as (
    select g.clave, g.ids
    from g
    join core.obras o on o.id = any(g.ids)
    group by g.clave, g.ids
    having count(distinct (o.legajo_canonico, o.fecha_visado, o.raw_ubicacion, o.ncp_formatted, o.tipo,
                           o.destino_uso, o.m2_total, o.expediente)) = 1
       and count(distinct o.propietario) <= 1
       and count(distinct o.profesional_proyecto) <= 1
       and count(distinct o.constructor) <= 1
  ),
  orden as (
    select i.clave, o.id,
           row_number() over (partition by i.clave order by
             (o.propietario is not null) desc, (o.geom_point is not null) desc,
             (select count(*) from core.obras_edit_log l where l.obra_id = o.id) desc,
             (o.source_file not like 'capa: %') desc, o.updated_at desc, o.id) as n
    from identicos i join core.obras o on o.id = any(i.ids)
  )
  select clave, (array_agg(id) filter (where n = 1))[1], array_agg(id) filter (where n > 1)
  from orden group by clave
$$;
revoke all on function privado.obras_grupos_identicos() from public, anon, authenticated;

create or replace function public.obras_identicos_cantidad()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin_o_agente() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return (select jsonb_build_object('grupos', count(*), 'obras_a_borrar', coalesce(sum(cardinality(borrar)), 0))
          from privado.obras_grupos_identicos());
end $$;

create or replace function public.obras_fusionar_identicas()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  grupos integer := 0;
  borradas integer := 0;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede fusionar obras' using errcode = '42501';
  end if;
  for r in select * from privado.obras_grupos_identicos() loop
    perform public.obras_fusionar(r.conservar, r.borrar, 'copia idéntica (fusión en bloque)');
    grupos := grupos + 1;
    borradas := borradas + cardinality(r.borrar);
  end loop;
  return jsonb_build_object('grupos', grupos, 'obras_borradas', borradas);
end $$;

revoke execute on function public.obras_identicos_cantidad(), public.obras_fusionar_identicas() from public, anon;
grant execute on function public.obras_identicos_cantidad(), public.obras_fusionar_identicas() to authenticated;

select count(*) as grupos_identicos, coalesce(sum(cardinality(borrar)), 0) as obras_que_se_borrarian
from privado.obras_grupos_identicos();
