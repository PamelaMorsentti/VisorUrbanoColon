-- ═══════════════════════════════════════════════════════════════════════════════
-- Gestión de obras desde el visor.
--   · Consultar / buscar: admin y agente.
--   · Cargar, modificar y borrar: SOLO admin.
--   · Cada cambio queda en core.obras_edit_log (campo, valor anterior, nuevo, quién).
--   · Cada borrado guarda la obra completa en privado.obras_borradas (se puede restaurar).
-- Requiere 01_acceso_por_roles.sql. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

create table if not exists privado.obras_borradas (
  id          bigserial primary key,
  obra_id     uuid not null,
  datos       jsonb not null,
  motivo      text,
  borrado_por text,
  borrado_at  timestamptz not null default now()
);
alter table privado.obras_borradas enable row level security;

create or replace function public.es_admin_o_agente() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.mi_rol() in ('admin', 'agente'), false)
$$;

-- Fila de obra para el formulario ─────────────────────────────────────────────
drop function if exists public.obras_buscar(text, integer);
create function public.obras_buscar(p_q text default null, p_limite integer default 50)
returns table (
  id uuid, legajo text, expediente text, fecha_visado date, tipo text, destino_uso text,
  propietario text, profesional text, constructor text, ubicacion text, direccion_obra text,
  ncp text, zonificacion text, m2_a_construir numeric, m2_relevado numeric, m2_total numeric,
  lon double precision, lat double precision, origen text, actualizado_at timestamptz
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
           o.source_file, o.updated_at
    from core.obras o
    where q is null
       or o.legajo_canonico = q
       or o.expediente ilike '%' || q || '%'
       or o.ncp_formatted ilike '%' || q || '%'
       or o.propietario ilike '%' || q || '%'
       or o.profesional_proyecto ilike '%' || q || '%'
       or o.constructor ilike '%' || q || '%'
       or o.raw_ubicacion ilike '%' || q || '%'
       or o.direccion_obra ilike '%' || q || '%'
    order by o.updated_at desc nulls last, o.fecha_visado desc nulls last
    limit greatest(1, least(coalesce(p_limite, 50), 500));
end $$;

-- Alta y modificación (solo admin) ────────────────────────────────────────────
create or replace function public.obra_guardar(p_id uuid, p_datos jsonb, p_motivo text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  quien text := coalesce(auth.jwt() ->> 'email', 'desconocido');
  antes jsonb;
  despues jsonb;
  nuevo_id uuid;
  campo text;
  lon double precision := nullif(p_datos ->> 'lon', '')::double precision;
  lat double precision := nullif(p_datos ->> 'lat', '')::double precision;
  v_ncp text := nullif(trim(p_datos ->> 'ncp'), '');
  campos text[] := array['legajo_canonico','expediente','fecha_visado','tipo','destino_uso','propietario',
    'profesional_proyecto','constructor','raw_ubicacion','direccion_obra','ncp_formatted','zonificacion',
    'm2_a_construir','m2_relevado','m2_total','lon','lat'];
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede cargar o modificar obras' using errcode = '42501';
  end if;
  if (lon is null) <> (lat is null) then raise exception 'Faltan coordenadas: indicar longitud y latitud'; end if;
  if lon is not null and (lon not between -58.40 and -58.00 or lat not between -32.40 and -32.05) then
    raise exception 'La ubicación (%, %) está fuera de Colón', lat, lon;
  end if;
  if v_ncp is not null and v_ncp !~ '^[0-9]{16}--[0-9]{3}--$' then
    raise exception 'Nomenclatura con formato inválido: % (esperado 0100010000000182--019--)', v_ncp;
  end if;

  if p_id is not null then
    select to_jsonb(o) || jsonb_build_object('lon', extensions.st_x(o.geom_point), 'lat', extensions.st_y(o.geom_point))
      into antes from core.obras o where o.id = p_id for update;
    if antes is null then raise exception 'No existe la obra %', p_id; end if;
    update core.obras o set
      legajo_canonico      = nullif(trim(p_datos ->> 'legajo'), ''),
      expediente           = nullif(trim(p_datos ->> 'expediente'), ''),
      fecha_visado         = nullif(p_datos ->> 'fecha_visado', '')::date,
      tipo                 = nullif(trim(p_datos ->> 'tipo'), ''),
      destino_uso          = nullif(trim(p_datos ->> 'destino_uso'), ''),
      propietario          = nullif(trim(p_datos ->> 'propietario'), ''),
      profesional_proyecto = nullif(trim(p_datos ->> 'profesional'), ''),
      constructor          = nullif(trim(p_datos ->> 'constructor'), ''),
      raw_ubicacion        = nullif(trim(p_datos ->> 'ubicacion'), ''),
      direccion_obra       = nullif(trim(p_datos ->> 'direccion_obra'), ''),
      ncp_formatted        = v_ncp,
      ncp                  = v_ncp,
      zonificacion         = nullif(trim(p_datos ->> 'zonificacion'), ''),
      m2_a_construir       = nullif(p_datos ->> 'm2_a_construir', '')::numeric,
      m2_relevado          = nullif(p_datos ->> 'm2_relevado', '')::numeric,
      m2_total             = nullif(p_datos ->> 'm2_total', '')::numeric,
      geom_point           = case when lon is null then null
                                  else extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326) end,
      updated_at           = now()
    where o.id = p_id;
    nuevo_id := p_id;
  else
    nuevo_id := gen_random_uuid();
    insert into core.obras (id, legajo_canonico, expediente, fecha_visado, tipo, destino_uso, propietario,
      profesional_proyecto, constructor, raw_ubicacion, direccion_obra, ncp_formatted, ncp, zonificacion,
      m2_a_construir, m2_relevado, m2_total, geom_point, source_file, source_row_number)
    values (nuevo_id,
      nullif(trim(p_datos ->> 'legajo'), ''), nullif(trim(p_datos ->> 'expediente'), ''),
      nullif(p_datos ->> 'fecha_visado', '')::date, nullif(trim(p_datos ->> 'tipo'), ''),
      nullif(trim(p_datos ->> 'destino_uso'), ''), nullif(trim(p_datos ->> 'propietario'), ''),
      nullif(trim(p_datos ->> 'profesional'), ''), nullif(trim(p_datos ->> 'constructor'), ''),
      nullif(trim(p_datos ->> 'ubicacion'), ''), nullif(trim(p_datos ->> 'direccion_obra'), ''),
      v_ncp, v_ncp, nullif(trim(p_datos ->> 'zonificacion'), ''),
      nullif(p_datos ->> 'm2_a_construir', '')::numeric, nullif(p_datos ->> 'm2_relevado', '')::numeric,
      nullif(p_datos ->> 'm2_total', '')::numeric,
      case when lon is null then null else extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326) end,
      'carga_visor', nuevo_id::text);
    antes := '{}'::jsonb;
  end if;

  select to_jsonb(o) || jsonb_build_object('lon', extensions.st_x(o.geom_point), 'lat', extensions.st_y(o.geom_point))
    into despues from core.obras o where o.id = nuevo_id;

  foreach campo in array campos loop
    if (antes ->> campo) is distinct from (despues ->> campo) then
      insert into core.obras_edit_log (obra_id, field_name, old_value, new_value, edited_by, reason)
      values (nuevo_id, campo, antes ->> campo, despues ->> campo, quien,
              coalesce(nullif(trim(p_motivo), ''), case when p_id is null then 'alta desde el visor' end));
    end if;
  end loop;
  return nuevo_id;
end $$;

-- Borrado (solo admin, con respaldo) ──────────────────────────────────────────
create or replace function public.obra_borrar(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare fila jsonb;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede borrar obras' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_motivo, '')), '') is null then
    raise exception 'Indicá el motivo del borrado';
  end if;
  select to_jsonb(o) into fila from core.obras o where o.id = p_id;
  if fila is null then raise exception 'No existe la obra %', p_id; end if;
  fila := fila || jsonb_build_object('historial',
    (select coalesce(jsonb_agg(to_jsonb(l) order by l.edited_at), '[]'::jsonb)
       from core.obras_edit_log l where l.obra_id = p_id));
  insert into privado.obras_borradas (obra_id, datos, motivo, borrado_por)
    values (p_id, fila, trim(p_motivo), auth.jwt() ->> 'email');
  delete from core.obras where id = p_id;
end $$;

-- Historial de una obra ───────────────────────────────────────────────────────
create or replace function public.obra_historial(p_id uuid)
returns table (campo text, anterior text, nuevo text, usuario text, motivo text, fecha timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin_o_agente() then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return query
    select l.field_name, l.old_value, l.new_value, l.edited_by, l.reason, l.edited_at
    from core.obras_edit_log l where l.obra_id = p_id order by l.edited_at desc, l.id desc;
end $$;

-- Puntos de obras para el mapa (usuarios con rol; sin datos personales) ────────
create or replace function public.obras_puntos()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(public.mi_rol(), '') not in ('admin', 'agente', 'profesional') then
    raise exception 'Sin permiso' using errcode = '42501';
  end if;
  return jsonb_build_object('type', 'FeatureCollection', 'features', coalesce((
    select jsonb_agg(jsonb_build_object(
      'type', 'Feature',
      'geometry', jsonb_build_object('type', 'Point', 'coordinates',
                    jsonb_build_array(extensions.st_x(o.geom_point), extensions.st_y(o.geom_point))),
      'properties', jsonb_strip_nulls(jsonb_build_object(
        'obra_id', o.id, 'legajo_canonico', o.legajo_canonico, 'expediente', o.expediente,
        'fecha_de_visado', o.fecha_visado, 'tipo', o.tipo, 'destino_uso', o.destino_uso,
        'raw_ubicacion', o.raw_ubicacion, 'ncp', o.ncp_formatted, 'ncp_formatted', o.ncp_formatted,
        'zonificacion', o.zonificacion, 'm2_total', o.m2_total,
        'profesional', o.profesional_proyecto, 'constructor', o.constructor,
        'ano', extract(year from o.fecha_visado)::int, 'origen', o.source_file,
        'fuente_datos', 'Supabase'))))
    from core.obras o where o.geom_point is not null), '[]'::jsonb));
end $$;

revoke execute on function public.es_admin_o_agente(), public.obras_buscar(text, integer),
  public.obra_guardar(uuid, jsonb, text), public.obra_borrar(uuid, text),
  public.obra_historial(uuid), public.obras_puntos() from public, anon;
grant execute on function public.es_admin_o_agente(), public.obras_buscar(text, integer),
  public.obra_guardar(uuid, jsonb, text), public.obra_borrar(uuid, text),
  public.obra_historial(uuid), public.obras_puntos() to authenticated;

-- Control: obras totales y cuántas tienen punto en el mapa.
select count(*) as obras, count(geom_point) as con_ubicacion from core.obras;
