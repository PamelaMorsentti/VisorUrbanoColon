-- ═══════════════════════════════════════════════════════════════════════════════
-- Posibles obras duplicadas y cómo resolverlas.
-- Criterios (cada grupo tiene 2 o más obras):
--   A) misma nomenclatura y misma fecha de visado, sin legajos distintos
--   B) mismo legajo, mismo año y misma manzana y parcela (aunque falte la sección)
-- Resolver (solo admin):
--   · Fusionar: se conserva una obra, se completan sus datos vacíos con los de las otras
--     y las otras se borran (con respaldo en privado.obras_borradas).
--   · "No es duplicado": el grupo deja de aparecer.
-- Requiere 01, 04 y 05. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

create table if not exists privado.obras_no_duplicados (
  clave       text primary key,          -- ids del grupo, ordenados
  marcado_por text,
  marcado_at  timestamptz not null default now()
);
alter table privado.obras_no_duplicados enable row level security;

-- Cálculo interno (sin permisos de API: solo lo usan las funciones de abajo)
create or replace function privado.obras_duplicados_calc(p_limite integer)
returns table (clave text, criterio text, cantidad integer, obras jsonb)
language plpgsql stable set search_path = '' as $$
begin
  return query
  with base as (
    select o.*, extract(year from o.fecha_visado)::int as anio,
           case when o.ncp_formatted ~ '^[0-9]{16}--[0-9]{3}--$' then substr(o.ncp_formatted, 13, 9) end as mz_pc
    from core.obras o
  ),
  grupos as (
    select 'Misma nomenclatura y fecha'::text as criterio, array_agg(b.id order by b.id) as ids
    from base b where b.ncp_formatted is not null and b.fecha_visado is not null
    group by b.ncp_formatted, b.fecha_visado
    having count(*) > 1 and count(distinct b.legajo_canonico) <= 1   -- legajos distintos = obras distintas
    union all
    select 'Mismo legajo, año, manzana y parcela', array_agg(b.id order by b.id)
    from base b where b.legajo_canonico is not null and b.anio is not null and b.mz_pc is not null
    group by b.legajo_canonico, b.anio, b.mz_pc having count(*) > 1
  ),
  unicos as (   -- el mismo conjunto puede salir por los dos criterios
    select array_to_string(g.ids, ',') as k, min(g.criterio) as criterio, g.ids
    from grupos g group by g.ids
  )
  select u.k, u.criterio, cardinality(u.ids),
         (select jsonb_agg(jsonb_build_object(
             'id', b.id, 'legajo', b.legajo_canonico, 'expediente', b.expediente,
             'fecha_visado', b.fecha_visado, 'tipo', b.tipo, 'destino_uso', b.destino_uso,
             'ubicacion', b.raw_ubicacion, 'ncp', b.ncp_formatted, 'm2_total', b.m2_total,
             'profesional', b.profesional_proyecto, 'constructor', b.constructor,
             'tiene_propietario', b.propietario is not null, 'tiene_punto', b.geom_point is not null,
             'origen', coalesce(b.datos_capa ->> 'fuente_datos', b.source_file),
             'cambios', (select count(*) from core.obras_edit_log l where l.obra_id = b.id))
           order by b.source_file not like 'capa: %' desc, b.updated_at desc)
          from base b where b.id = any(u.ids))
  from unicos u
  where not exists (select 1 from privado.obras_no_duplicados n where n.clave = u.k)
  order by (select max(b.fecha_visado) from base b where b.id = any(u.ids)) desc nulls last
  limit greatest(1, least(coalesce(p_limite, 200), 1000));
end $$;
revoke all on function privado.obras_duplicados_calc(integer) from public, anon, authenticated;

create or replace function public.obras_duplicados(p_limite integer default 200)
returns table (clave text, criterio text, cantidad integer, obras jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin_o_agente() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return query select * from privado.obras_duplicados_calc(p_limite);
end $$;

create or replace function public.obras_no_duplicado(p_clave text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede resolver duplicados' using errcode = '42501';
  end if;
  insert into privado.obras_no_duplicados (clave, marcado_por)
    values (p_clave, auth.jwt() ->> 'email') on conflict (clave) do nothing;
end $$;

-- Fusionar: conservar p_conservar, completar sus campos vacíos y borrar las demás.
create or replace function public.obras_fusionar(p_conservar uuid, p_borrar uuid[], p_motivo text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  quien text := coalesce(auth.jwt() ->> 'email', 'desconocido');
  antes jsonb;
  despues jsonb;
  campo text;
  otra uuid;
  campos text[] := array['legajo_canonico','expediente','fecha_visado','tipo','destino_uso','propietario',
    'profesional_proyecto','constructor','raw_ubicacion','direccion_obra','ncp_formatted','zonificacion',
    'm2_a_construir','m2_relevado','m2_total'];
  motivo text := coalesce(nullif(trim(p_motivo), ''), 'fusión de obras duplicadas');
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede fusionar obras' using errcode = '42501';
  end if;
  if p_borrar is null or cardinality(p_borrar) = 0 then raise exception 'No hay obras para fusionar'; end if;
  if p_conservar = any(p_borrar) then raise exception 'La obra que se conserva no puede estar entre las que se borran'; end if;
  if (select count(*) from core.obras where id = any(p_borrar)) <> cardinality(p_borrar) then
    raise exception 'Alguna de las obras ya no existe';
  end if;

  select to_jsonb(o) || jsonb_build_object('punto', o.geom_point is not null) into antes
    from core.obras o where o.id = p_conservar for update;
  if antes is null then raise exception 'No existe la obra que se conserva'; end if;

  -- completar vacíos (en orden: la obra más reciente primero)
  update core.obras k set
    legajo_canonico      = coalesce(k.legajo_canonico, s.legajo_canonico),
    expediente           = coalesce(k.expediente, s.expediente),
    fecha_visado         = coalesce(k.fecha_visado, s.fecha_visado),
    tipo                 = coalesce(k.tipo, s.tipo),
    destino_uso          = coalesce(k.destino_uso, s.destino_uso),
    propietario          = coalesce(k.propietario, s.propietario),
    profesional_proyecto = coalesce(k.profesional_proyecto, s.profesional_proyecto),
    constructor          = coalesce(k.constructor, s.constructor),
    raw_ubicacion        = coalesce(k.raw_ubicacion, s.raw_ubicacion),
    direccion_obra       = coalesce(k.direccion_obra, s.direccion_obra),
    ncp_formatted        = coalesce(k.ncp_formatted, s.ncp_formatted),
    ncp                  = coalesce(k.ncp, s.ncp),
    zonificacion         = coalesce(k.zonificacion, s.zonificacion),
    m2_a_construir       = coalesce(k.m2_a_construir, s.m2_a_construir),
    m2_relevado          = coalesce(k.m2_relevado, s.m2_relevado),
    m2_total             = coalesce(k.m2_total, s.m2_total),
    geom_point           = coalesce(k.geom_point, s.geom_point),
    datos_capa           = coalesce(k.datos_capa, s.datos_capa),
    updated_at           = now()
  from (
    select
      (array_agg(o.legajo_canonico order by o.updated_at desc) filter (where o.legajo_canonico is not null))[1] legajo_canonico,
      (array_agg(o.expediente order by o.updated_at desc) filter (where o.expediente is not null))[1] expediente,
      (array_agg(o.fecha_visado order by o.updated_at desc) filter (where o.fecha_visado is not null))[1] fecha_visado,
      (array_agg(o.tipo order by o.updated_at desc) filter (where o.tipo is not null))[1] tipo,
      (array_agg(o.destino_uso order by o.updated_at desc) filter (where o.destino_uso is not null))[1] destino_uso,
      (array_agg(o.propietario order by o.updated_at desc) filter (where o.propietario is not null))[1] propietario,
      (array_agg(o.profesional_proyecto order by o.updated_at desc) filter (where o.profesional_proyecto is not null))[1] profesional_proyecto,
      (array_agg(o.constructor order by o.updated_at desc) filter (where o.constructor is not null))[1] constructor,
      (array_agg(o.raw_ubicacion order by o.updated_at desc) filter (where o.raw_ubicacion is not null))[1] raw_ubicacion,
      (array_agg(o.direccion_obra order by o.updated_at desc) filter (where o.direccion_obra is not null))[1] direccion_obra,
      (array_agg(o.ncp_formatted order by o.updated_at desc) filter (where o.ncp_formatted is not null))[1] ncp_formatted,
      (array_agg(o.ncp order by o.updated_at desc) filter (where o.ncp is not null))[1] ncp,
      (array_agg(o.zonificacion order by o.updated_at desc) filter (where o.zonificacion is not null))[1] zonificacion,
      (array_agg(o.m2_a_construir order by o.updated_at desc) filter (where o.m2_a_construir is not null))[1] m2_a_construir,
      (array_agg(o.m2_relevado order by o.updated_at desc) filter (where o.m2_relevado is not null))[1] m2_relevado,
      (array_agg(o.m2_total order by o.updated_at desc) filter (where o.m2_total is not null))[1] m2_total,
      (array_agg(o.geom_point order by o.updated_at desc) filter (where o.geom_point is not null))[1] geom_point,
      (array_agg(o.datos_capa order by o.updated_at desc) filter (where o.datos_capa is not null))[1] datos_capa
    from core.obras o where o.id = any(p_borrar)
  ) s
  where k.id = p_conservar;

  select to_jsonb(o) || jsonb_build_object('punto', o.geom_point is not null) into despues
    from core.obras o where o.id = p_conservar;
  foreach campo in array campos || array['punto'] loop
    if (antes ->> campo) is distinct from (despues ->> campo) then
      insert into core.obras_edit_log (obra_id, field_name, old_value, new_value, edited_by, reason)
      values (p_conservar, campo, antes ->> campo, despues ->> campo, quien, motivo);
    end if;
  end loop;

  foreach otra in array p_borrar loop
    perform public.obra_borrar(otra, motivo || ' (se conservó ' || p_conservar || ')');
  end loop;
end $$;

-- Contador para el tablero
create or replace function public.obras_duplicados_cantidad()
returns integer
language sql stable security definer set search_path = '' as $$
  select case when public.es_admin_o_agente() then (select count(*)::int from privado.obras_duplicados_calc(1000)) end
$$;

revoke execute on function public.obras_duplicados(integer), public.obras_no_duplicado(text),
  public.obras_fusionar(uuid, uuid[], text), public.obras_duplicados_cantidad() from public, anon;
grant execute on function public.obras_duplicados(integer), public.obras_no_duplicado(text),
  public.obras_fusionar(uuid, uuid[], text), public.obras_duplicados_cantidad() to authenticated;

select count(*) as grupos_de_posibles_duplicados,
       coalesce(sum(cantidad), 0) as obras_involucradas
from privado.obras_duplicados_calc(1000);
