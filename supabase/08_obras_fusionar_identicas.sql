-- ═══════════════════════════════════════════════════════════════════════════════
-- Fusión en bloque de copias idénticas (solo admin).
-- Un grupo de posibles duplicados es "idéntico" si sus obras no se contradicen en legajo,
-- fecha, ubicación, nomenclatura, m², expediente, propietario, profesional ni
-- constructor (un dato vacío en una copia no cuenta como diferencia).
-- Se conserva la copia con más información (propietario, punto, correcciones, planilla
-- original); las otras se borran con respaldo, igual que en la fusión manual.
-- Requiere 07. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

-- Texto normalizado para comparar: sin espacios de más, minúsculas, "N°/Nº/N." iguales, vacío = nulo.
create or replace function privado.txt_norm(t text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(regexp_replace(lower(trim(coalesce(t, ''))), 'n\s*[°º.]\s*', 'nº ', 'g'), '\s+', ' ', 'g'), '')
$$;
revoke all on function privado.txt_norm(text) from public, anon, authenticated;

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
    -- campo por campo: un dato vacío no cuenta como diferencia; se ignoran espacios y mayúsculas
    having count(distinct privado.txt_norm(o.legajo_canonico)) <= 1
       and count(distinct o.fecha_visado) <= 1
       and count(distinct privado.txt_norm(o.raw_ubicacion)) <= 1
       and count(distinct o.ncp_formatted) <= 1
       -- tipo y destino no se comparan: las planillas y los listados los escriben distinto
       -- ("A CONSTRUIR" / "Vivienda unifamiliar"); al fusionar se conservan los de la copia elegida
       and count(distinct round(o.m2_total, 2)) <= 1
       and count(distinct privado.txt_norm(o.expediente)) <= 1
       and count(distinct privado.txt_norm(o.propietario)) <= 1
       and count(distinct privado.txt_norm(o.profesional_proyecto)) <= 1
       and count(distinct privado.txt_norm(o.constructor)) <= 1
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
