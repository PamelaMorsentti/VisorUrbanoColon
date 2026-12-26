-- ═══════════════════════════════════════════════════════════════════════════════
-- Paso 1 de 2: preparar la base para que la capa de obras del mapa salga de Supabase.
-- Crea la tabla de importación core.obras_capa_import (vacía) y las funciones nuevas.
-- Después: Table Editor → esquema core → obras_capa_import → Import data from CSV
-- (archivo obras_capa_import.csv) y correr 06_capa_obras_fusionar.sql.
-- Requiere 01 y 04. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table core.obras add column if not exists capa_clave text;
alter table core.obras add column if not exists datos_capa jsonb;
create unique index if not exists obras_capa_clave_uq on core.obras (capa_clave);

create table if not exists core.obras_capa_import (
  clave             text primary key,
  fuente            text,
  ano               text,
  source_row_number text,
  legajo            text,
  fecha             text,
  ncp               text,
  lon               text,
  lat               text,
  datos             text
);
alter table core.obras_capa_import enable row level security;

-- Nomenclatura → sección, grupo, manzana, parcela ─────────────────────────────
-- 0100011010480379--002--  =  010001 | sección 101 | grupo 048 | manzana 0379 | parcela 002
create or replace function public.ncp_partes(p_ncp text)
returns jsonb language sql immutable set search_path = '' as $$
  select case when p_ncp ~ '^[0-9]{16}--[0-9]{3}--$' then jsonb_build_object(
    'seccion', substr(p_ncp, 7, 3)::int, 'grupo', substr(p_ncp, 10, 3)::int,
    'manzana', substr(p_ncp, 13, 4)::int, 'parcela', substr(p_ncp, 19, 3)::int) end
$$;
grant execute on function public.ncp_partes(text) to anon, authenticated;

-- Búsqueda de obras con los datos de la planilla para ubicar a mano ─────────────
drop function if exists public.obras_buscar(text, integer);
create function public.obras_buscar(p_q text default null, p_limite integer default 50)
returns table (
  id uuid, legajo text, expediente text, fecha_visado date, tipo text, destino_uso text,
  propietario text, profesional text, constructor text, ubicacion text, direccion_obra text,
  ncp text, zonificacion text, m2_a_construir numeric, m2_relevado numeric, m2_total numeric,
  lon double precision, lat double precision, origen text, actualizado_at timestamptz,
  planilla jsonb
)
language plpgsql security definer set search_path = '' as $$
declare q text := nullif(trim(coalesce(p_q, '')), '');
begin
  if not public.es_admin_o_agente() then
    raise exception 'Sin permiso para consultar obras' using errcode = '42501';
  end if;
  insert into privado.consultas_log (user_id, email, tipo, clave)
    values (auth.uid(), auth.jwt() ->> 'email', 'obras_buscar', q);
  return query
    select o.id, o.legajo_canonico, o.expediente, o.fecha_visado, o.tipo, o.destino_uso,
           o.propietario, o.profesional_proyecto, o.constructor, o.raw_ubicacion, o.direccion_obra,
           o.ncp_formatted, o.zonificacion, o.m2_a_construir, o.m2_relevado, o.m2_total,
           extensions.st_x(o.geom_point)::double precision, extensions.st_y(o.geom_point)::double precision,
           o.source_file, o.updated_at,
           jsonb_strip_nulls(jsonb_build_object(
             'manzana', nullif(trim(w.manzana), ''), 'parcela', nullif(trim(w.parcela), ''),
             'ex_quinta', nullif(trim(w.ex_quinta), ''), 'concesion', nullif(trim(w.concesion), ''),
             'partida_municipal', nullif(trim(w.partida_municipal), ''),
             'partida_provincial', nullif(trim(w.partida_provincial), ''),
             'plano_de_mensura', nullif(trim(w.plano_de_mensura), ''),
             'direccion_de_obra', nullif(trim(w.direccion_de_obra), ''),
             'ubicacion_planilla', nullif(trim(w.ubicacion), ''),
             'seccion_capa', nullif(o.datos_capa ->> 'sec', ''), 'grupo_capa', nullif(o.datos_capa ->> 'gru', ''),
             'manzana_capa', nullif(o.datos_capa ->> 'nmanz', ''), 'parcela_capa', nullif(o.datos_capa ->> 'nparc', ''),
             'ubicado_por', nullif(o.datos_capa ->> 'geolocation_source', ''),
             'calidad_ubicacion', nullif(o.datos_capa ->> 'location_verification_status', '')))
             || coalesce(jsonb_build_object('nomenclatura', public.ncp_partes(o.ncp_formatted)), '{}'::jsonb)
    from core.obras o
    left join lateral (
      select * from core.obras_ingest_wide w
      where w.source_file = o.source_file and w.source_row_number = o.source_row_number limit 1
    ) w on true
    where q is null
       or o.id::text = q
       or o.legajo_canonico = q
       or o.expediente ilike '%' || q || '%'
       or o.ncp_formatted ilike '%' || q || '%'
       or o.propietario ilike '%' || q || '%'
       or o.profesional_proyecto ilike '%' || q || '%'
       or o.constructor ilike '%' || q || '%'
       or o.raw_ubicacion ilike '%' || q || '%'
       or o.direccion_obra ilike '%' || q || '%'
       or (q = 'sin ubicar' and o.geom_point is null)
    order by o.updated_at desc nulls last, o.fecha_visado desc nulls last
    limit greatest(1, least(coalesce(p_limite, 50), 500));
end $$;
revoke execute on function public.obras_buscar(text, integer) from public, anon;
grant execute on function public.obras_buscar(text, integer) to authenticated;

-- Capa de obras del mapa (todos; datos personales solo para admin/agente) ──────
create or replace function public.obras_mapa()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r text := coalesce(public.mi_rol(), '');
  interno boolean := r in ('admin', 'agente');
  tecnico boolean := r in ('admin', 'agente', 'profesional');
begin
  return jsonb_build_object('type', 'FeatureCollection', 'features', coalesce((
    select jsonb_agg(jsonb_build_object(
      'type', 'Feature',
      'geometry', jsonb_build_object('type', 'Point', 'coordinates',
                    jsonb_build_array(round(extensions.st_x(o.geom_point)::numeric, 7),
                                      round(extensions.st_y(o.geom_point)::numeric, 7))),
      'properties',
        -- datos originales de la capa (sin campos que se reemplazan abajo)
        (coalesce(o.datos_capa, '{}'::jsonb)
           - 'lon' - 'lat' - 'expediente' - 'categoria' - 'terreno_m2' - 'indicadores_f_o_s' - 'f_o_t'
           - 'ingreso' - 'archivo_origen')
        || jsonb_strip_nulls(jsonb_build_object(
          'obra_id', o.id,
          'legajo_canonico', o.legajo_canonico,
          'fecha_de_visado', o.fecha_visado,
          'ano', coalesce(extract(year from o.fecha_visado)::int::text, o.datos_capa ->> 'ano'),
          'tipo', o.tipo, 'destino_uso', o.destino_uso,
          'raw_ubicacion', o.raw_ubicacion, 'zonificacion', o.zonificacion,
          'ncp', o.ncp_formatted, 'ncp_formatted', o.ncp_formatted,
          'm2_total', o.m2_total, 'm2_a_construir_total', o.m2_a_construir,
          'fuente_datos', coalesce(o.datos_capa ->> 'fuente_datos',
                                   case when o.source_file = 'carga_visor' then 'Carga desde el visor'
                                        else 'Listado Excel (' || o.source_file || ')' end),
          'expediente', case when tecnico then o.expediente end,
          'profesional_proyecto', case when tecnico then o.profesional_proyecto end,
          'constructor', case when tecnico then o.constructor end,
          'propietario', case when interno then o.propietario end))))
    from core.obras o where o.geom_point is not null), '[]'::jsonb));
end $$;
revoke execute on function public.obras_mapa() from public;
grant execute on function public.obras_mapa() to anon, authenticated;

-- Tablero del administrador ───────────────────────────────────────────────────
create or replace function public.tablero_obras()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  res jsonb;
  es_adm boolean := public.es_admin();
begin
  if not public.es_admin_o_agente() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  with o as (
    select x.*,
           case when extract(year from x.fecha_visado) between 1950 and extract(year from now()) + 1
                then extract(year from x.fecha_visado)::int end as anio,
           coalesce(nullif(lower(trim(x.destino_uso)), ''), 'sin dato') as destino,
           coalesce(nullif(trim(x.zonificacion), ''), 'sin dato') as zona,
           exists (select 1 from privado.parcela_titular t where t.ncp = x.ncp_formatted) as ncp_ok
    from core.obras x
  )
  select jsonb_build_object(
    'actualizado', now(),
    'totales', (select jsonb_build_object(
        'obras', count(*),
        'con_punto', count(*) filter (where geom_point is not null),
        'sin_punto', count(*) filter (where geom_point is null),
        'con_ncp', count(*) filter (where ncp_formatted is not null),
        'ncp_en_catastro', count(*) filter (where ncp_ok),
        'm2_total', round(coalesce(sum(m2_total), 0)),
        'm2_a_construir', round(coalesce(sum(m2_a_construir), 0)),
        'cargadas_visor', count(*) filter (where source_file = 'carga_visor'),
        'anio_min', min(anio), 'anio_max', max(anio)) from o),
    'por_anio', (select coalesce(jsonb_agg(jsonb_build_object('anio', anio, 'obras', n, 'm2', m2) order by anio), '[]')
       from (select anio, count(*) n, round(coalesce(sum(m2_total), 0)) m2 from o where anio is not null group by anio) s),
    'por_destino', (select coalesce(jsonb_agg(jsonb_build_object('nombre', destino, 'obras', n, 'm2', m2) order by n desc), '[]')
       from (select destino, count(*) n, round(coalesce(sum(m2_total), 0)) m2 from o group by destino order by n desc limit 12) s),
    'por_zona', (select coalesce(jsonb_agg(jsonb_build_object('nombre', zona, 'obras', n, 'm2', m2) order by n desc), '[]')
       from (select zona, count(*) n, round(coalesce(sum(m2_total), 0)) m2 from o group by zona order by n desc limit 15) s),
    'por_origen', (select coalesce(jsonb_agg(jsonb_build_object('nombre', f, 'obras', n, 'sin_punto', sp) order by n desc), '[]')
       from (select coalesce(datos_capa ->> 'fuente_datos', case when source_file = 'carga_visor' then 'Carga desde el visor' else 'Planillas ' || source_file end) f,
                    count(*) n, count(*) filter (where geom_point is null) sp from o group by 1) s),
    'calidad', (select jsonb_build_object(
        'sin_fecha', count(*) filter (where fecha_visado is null),
        'fecha_dudosa', count(*) filter (where fecha_visado is not null and anio is null),
        'sin_legajo', count(*) filter (where legajo_canonico is null),
        'sin_ncp', count(*) filter (where ncp_formatted is null),
        'ncp_no_encontrada', count(*) filter (where ncp_formatted is not null and not ncp_ok),
        'sin_m2', count(*) filter (where coalesce(m2_total, 0) = 0),
        'm2_mayor_5000', count(*) filter (where m2_total > 5000)) from o),
    'sin_ubicar', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'legajo', legajo_canonico, 'anio', anio,
         'ubicacion', raw_ubicacion, 'ncp', ncp_formatted) order by fecha_visado desc nulls last), '[]')
       from (select * from o where geom_point is null order by fecha_visado desc nulls last limit 60) s),
    'ultimos_cambios', (select coalesce(jsonb_agg(jsonb_build_object('obra_id', l.obra_id, 'legajo', x.legajo_canonico,
         'campo', l.field_name, 'usuario', l.edited_by, 'fecha', l.edited_at, 'motivo', l.reason) order by l.edited_at desc), '[]')
       from (select * from core.obras_edit_log order by edited_at desc limit 25) l
       left join core.obras x on x.id = l.obra_id),
    'consultas', case when es_adm then (select coalesce(jsonb_agg(jsonb_build_object('email', c.email, 'tipo', c.tipo,
         'clave', c.clave, 'fecha', c.consultado_at) order by c.consultado_at desc), '[]')
       from (select * from privado.consultas_log where tipo <> 'obras_buscar' order by consultado_at desc limit 25) c) end,
    'consultas_por_usuario', case when es_adm then (select coalesce(jsonb_agg(jsonb_build_object('email', email, 'consultas', n, 'ultima', u) order by n desc), '[]')
       from (select email, count(*) n, max(consultado_at) u from privado.consultas_log
             where consultado_at > now() - interval '30 days' group by email) s) end,
    'borradas', case when es_adm then (select count(*) from privado.obras_borradas) end
  ) into res;
  return res;
end $$;
revoke execute on function public.tablero_obras() from public, anon;
grant execute on function public.tablero_obras() to authenticated;

select 'listo: ahora importar obras_capa_import.csv y correr 06' as siguiente_paso;
