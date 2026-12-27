-- ═══════════════════════════════════════════════════════════════════════════════
-- Paso 2 de 2 — Rehacer las obras desde las planillas de Obras Privadas.
-- Antes: correr 10 e importar planilla_obras.csv → core.planilla_obras_import y
-- planilla_parcelas.csv → core.planilla_parcelas_import (Table Editor → Import data from CSV).
--
-- Qué hace:
--   1. Guarda una copia completa de las obras y de su historial (privado.*_respaldo_20261227).
--   2. Reemplaza las obras que venían de planillas y listados por las de las planillas, con
--      todas sus parcelas. Conserva las cargadas desde el visor y las del índice de legajos
--      digitalizados (PDF) de años o legajos que las planillas no tienen.
--   3. Pasa a las parcelas los puntos que se corrigieron a mano.
--   4. Actualiza las funciones del mapa, la ficha, la búsqueda y el tablero.
-- Se puede volver a correr: la segunda vez no borra ni pisa correcciones (solo completa lo que falte).
-- ═══════════════════════════════════════════════════════════════════════════════

do $$ begin
  if (select count(*) from core.planilla_obras_import) = 0 or (select count(*) from core.planilla_parcelas_import) = 0 then
    raise exception 'Faltan importar planilla_obras.csv y/o planilla_parcelas.csv';
  end if;
end $$;

-- 1 · Respaldo (solo la primera vez) ──────────────────────────────────────────
do $$ begin
  if to_regclass('privado.obras_respaldo_20261227') is null then
    create table privado.obras_respaldo_20261227 as select * from core.obras;
    create table privado.obras_edit_log_respaldo_20261227 as select * from core.obras_edit_log;
    alter table privado.obras_respaldo_20261227 enable row level security;
    alter table privado.obras_edit_log_respaldo_20261227 enable row level security;
  end if;
end $$;

-- 2 · Puntos corregidos a mano en la versión anterior ──────────────────────────
drop table if exists puntos_manuales;
create temp table puntos_manuales as
select coalesce(nullif(substring(r.source_file from '(\d{4})\.csv'), '')::int,
                nullif(r.datos_capa ->> 'ano', '')::int,
                extract(year from r.fecha_visado)::int) as anio,
       nullif(trim(r.legajo_canonico), '') as legajo,
       r.geom_point
from privado.obras_respaldo_20261227 r
where r.geom_point is not null
  and (r.datos_capa ->> 'geolocation_source' = 'admin_override'
       or exists (select 1 from privado.obras_edit_log_respaldo_20261227 l
                  where l.obra_id = r.id and l.field_name in ('lon', 'lat')));

-- 3 · Quitar lo que viene de planillas y listados (queda en el respaldo) ───────
-- (solo la primera vez: si ya hay obras de planillas no se borra nada, así no se pierden
-- las correcciones hechas después)
delete from core.obras
where coalesce(source_file, '') <> 'carga_visor'
  and coalesce(source_file, '') not like 'capa: Índice de PDF%'
  and coalesce(calidad_registro, '') <> 'planilla'
  and not exists (select 1 from core.obras x where x.calidad_registro = 'planilla');

-- 4 · Cargar las obras de las planillas ────────────────────────────────────────
insert into core.obras (
  planilla_clave, source_file, source_row_number, anio, estado, tipo_registro, calidad_registro,
  legajo_canonico, expediente, ingreso, condicion, fecha_visado, final_obra, propietario, establecimiento,
  profesional_proyecto, direccion_obra, estructura, constructor, tipo, destino_uso, categoria, categoria_hotelera,
  monto, derechos, avance, n_relevamiento, n_prox_inaugurar, n_a_construir, n_ampliacion, n_proyectado,
  parcelas_cantidad)
select i.clave, 'planilla: ' || i.fuente || ' / ' || i.hoja, i.clave, nullif(i.anio, '')::int, i.estado,
       i.tipo_registro, 'planilla',
       nullif(i.legajo, ''), nullif(i.expediente, ''), nullif(i.ingreso, '')::date, nullif(i.condicion, ''),
       nullif(i.fecha_visado, '')::date, nullif(i.final_obra, '')::date, nullif(i.propietario, ''),
       nullif(i.establecimiento, ''), nullif(i.profesional, ''), nullif(i.direccion_obra, ''),
       nullif(i.estructura, ''), nullif(i.constructor, ''),
       -- tipo de intervención (condición del trámite o columnas de la planilla); destino = columna "Tipo"
       coalesce(nullif(i.condicion, ''),
                case when nullif(i.n_a_construir, '') is not null then 'A CONSTRUIR'
                     when nullif(i.n_ampliacion, '') is not null then 'AMPLIACIÓN'
                     when nullif(i.n_relevamiento, '') is not null then 'RELEVAMIENTO'
                     when nullif(i.n_proyectado, '') is not null then 'PROYECTADO'
                     when nullif(i.n_prox_inaugurar, '') is not null then 'PRÓXIMO A INAUGURAR' end),
       nullif(i.tipo, ''),
       nullif(i.categoria, ''), nullif(i.categoria_hotelera, ''), privado.m2_num(nullif(i.monto, '')),
       privado.m2_num(nullif(i.derechos, '')), nullif(i.avance, ''), nullif(i.n_relevamiento, ''),
       nullif(i.n_prox_inaugurar, ''), nullif(i.n_a_construir, ''), nullif(i.n_ampliacion, ''),
       nullif(i.n_proyectado, ''), nullif(i.parcelas, '')::int
from core.planilla_obras_import i
on conflict (planilla_clave) do nothing;

-- 5 · Parcelas ─────────────────────────────────────────────────────────────────
insert into core.obras_parcelas (
  obra_id, orden, fila, plano_mensura, partida_provincial, partida_municipal, concesion, ex_quinta, manzana,
  parcela, zonificacion, ubicacion, m2_antecedente_vivienda, m2_antecedente_local, m2_relevado_vivienda,
  m2_relevado_local, m2_a_construir_vivienda, m2_a_construir_local, habitaciones_existente, habitaciones_nuevo,
  locales_existente, locales_nuevo, plazas_existente, plazas_nuevo, terreno, fos, fot, observaciones,
  continuacion_sin_combinar, ncp_formatted, geom_point, ubicado_por, datos)
select o.id, p.orden::int, nullif(p.fila, '')::int, nullif(p.plano_mensura, ''), nullif(p.partida_provincial, ''),
       nullif(p.partida_municipal, ''), nullif(p.concesion, ''), nullif(p.ex_quinta, ''), nullif(p.manzana, ''),
       nullif(p.parcela, ''), nullif(p.zonificacion, ''), nullif(p.ubicacion, ''),
       nullif(p.m2_antecedente_vivienda, '')::numeric, nullif(p.m2_antecedente_local, '')::numeric,
       nullif(p.m2_relevado_vivienda, '')::numeric, nullif(p.m2_relevado_local, '')::numeric,
       nullif(p.m2_a_construir_vivienda, '')::numeric, nullif(p.m2_a_construir_local, '')::numeric,
       nullif(p.habitaciones_existente, '')::numeric, nullif(p.habitaciones_nuevo, '')::numeric,
       nullif(p.locales_existente, '')::numeric, nullif(p.locales_nuevo, '')::numeric,
       nullif(p.plazas_existente, '')::numeric, nullif(p.plazas_nuevo, '')::numeric,
       nullif(p.terreno, '')::numeric, nullif(p.fos, '')::numeric, nullif(p.fot, '')::numeric,
       nullif(p.observaciones, ''), p.continuacion_sin_combinar = 'true', nullif(p.ncp, ''),
       case when nullif(p.lon, '') is not null
            then extensions.st_setsrid(extensions.st_makepoint(p.lon::double precision, p.lat::double precision), 4326) end,
       nullif(p.ubicado_por, ''), nullif(p.datos, '')::jsonb
from core.planilla_parcelas_import p
join core.obras o on o.planilla_clave = p.obra_clave
where not exists (select 1 from core.obras_parcelas x where x.obra_id = o.id and x.orden = p.orden::int);

-- 6 · Puntos manuales anteriores → primera parcela de la misma obra (año + legajo) ─
update core.obras_parcelas p set
  geom_point = m.geom_point, ubicado_por = 'manual (versión anterior)', updated_at = now()
from core.obras o
join (select distinct on (anio, legajo) anio, legajo, geom_point from puntos_manuales where legajo is not null) m
  on m.anio = o.anio and m.legajo = o.legajo_canonico
where p.obra_id = o.id and p.orden = 1 and o.calidad_registro = 'planilla'
  and coalesce(p.ubicado_por, '') not like 'manual%';

-- 7 · Totales de la obra desde sus parcelas ────────────────────────────────────
update core.obras o set
  m2_antecedente_vivienda = s.av, m2_antecedente_local = s.al,
  m2_relevado_vivienda = s.rv, m2_relevado_local = s.rl,
  m2_a_construir_vivienda = s.cv, m2_a_construir_local = s.cl,
  m2_antecedente = nullif(coalesce(s.av, 0) + coalesce(s.al, 0), 0),
  m2_relevado    = nullif(coalesce(s.rv, 0) + coalesce(s.rl, 0), 0),
  m2_a_construir = nullif(coalesce(s.cv, 0) + coalesce(s.cl, 0), 0),
  m2_total = nullif(coalesce(s.av, 0) + coalesce(s.al, 0) + coalesce(s.rv, 0) + coalesce(s.rl, 0)
                    + coalesce(s.cv, 0) + coalesce(s.cl, 0), 0),
  ncp_formatted = s.ncp, ncp = s.ncp, raw_ubicacion = coalesce(o.raw_ubicacion, s.ubic),
  zonificacion = coalesce(o.zonificacion, s.zona), geom_point = s.punto, updated_at = now()
from (
  select p.obra_id,
         sum(p.m2_antecedente_vivienda) av, sum(p.m2_antecedente_local) al,
         sum(p.m2_relevado_vivienda) rv, sum(p.m2_relevado_local) rl,
         sum(p.m2_a_construir_vivienda) cv, sum(p.m2_a_construir_local) cl,
         (array_agg(p.ncp_formatted order by p.orden) filter (where p.ncp_formatted is not null))[1] ncp,
         (array_agg(p.ubicacion order by p.orden) filter (where p.ubicacion is not null))[1] ubic,
         (array_agg(p.zonificacion order by p.orden) filter (where p.zonificacion is not null))[1] zona,
         (array_agg(p.geom_point order by p.orden) filter (where p.geom_point is not null))[1] punto
  from core.obras_parcelas p group by p.obra_id
) s
where s.obra_id = o.id and o.calidad_registro = 'planilla';

-- 8 · Índice de PDF: queda solo lo que las planillas no tienen ─────────────────
update core.obras set calidad_registro = 'indice_pdf',
       anio = coalesce(anio, nullif(datos_capa ->> 'ano', '')::int, extract(year from fecha_visado)::int),
       estado = coalesce(estado, 'visado'), tipo_registro = coalesce(tipo_registro, 'tramite')
where source_file like 'capa: Índice de PDF%';
delete from core.obras x
where x.calidad_registro = 'indice_pdf' and x.legajo_canonico is not null
  and exists (select 1 from core.obras o where o.calidad_registro = 'planilla'
              and o.anio = x.anio and o.legajo_canonico = x.legajo_canonico);
-- una parcela por obra del índice, con su punto
insert into core.obras_parcelas (obra_id, orden, ncp_formatted, geom_point, ubicacion, ubicado_por, datos)
select o.id, 1, o.ncp_formatted, o.geom_point, o.raw_ubicacion, 'indice_pdf', o.datos_capa
from core.obras o
where o.calidad_registro = 'indice_pdf' and not exists (select 1 from core.obras_parcelas p where p.obra_id = o.id);
update core.obras set calidad_registro = 'carga_visor', estado = coalesce(estado, 'visado'),
       tipo_registro = coalesce(tipo_registro, 'tramite'), anio = coalesce(anio, extract(year from fecha_visado)::int)
where source_file = 'carga_visor';
insert into core.obras_parcelas (obra_id, orden, ncp_formatted, geom_point, ubicacion, ubicado_por)
select o.id, 1, o.ncp_formatted, o.geom_point, o.raw_ubicacion, 'carga_visor'
from core.obras o
where o.calidad_registro = 'carga_visor' and not exists (select 1 from core.obras_parcelas p where p.obra_id = o.id);

-- ═══ Funciones ═══════════════════════════════════════════════════════════════

-- Obras cargadas desde el visor: su parcela 1 sigue a los datos de la obra
create or replace function privado.obra_visor_parcela() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.source_file, '') <> 'carga_visor' then return new; end if;
  if new.calidad_registro is distinct from 'carga_visor' then
    update core.obras set calidad_registro = 'carga_visor', estado = coalesce(estado, 'visado'),
           tipo_registro = coalesce(tipo_registro, 'tramite'), parcelas_cantidad = 1,
           anio = coalesce(anio, extract(year from fecha_visado)::int)
    where id = new.id;
  end if;
  insert into core.obras_parcelas (obra_id, orden, ncp_formatted, geom_point, ubicacion, zonificacion,
                                   m2_a_construir_vivienda, m2_relevado_vivienda, ubicado_por)
  values (new.id, 1, new.ncp_formatted, new.geom_point, new.raw_ubicacion, new.zonificacion,
          new.m2_a_construir, new.m2_relevado, 'carga_visor')
  on conflict do nothing;
  update core.obras_parcelas set ncp_formatted = new.ncp_formatted, geom_point = new.geom_point,
         ubicacion = new.raw_ubicacion, zonificacion = new.zonificacion,
         m2_a_construir_vivienda = new.m2_a_construir, m2_relevado_vivienda = new.m2_relevado, updated_at = now()
  where obra_id = new.id and orden = 1;
  return new;
end $$;
create unique index if not exists obras_parcelas_obra_orden_uq on core.obras_parcelas (obra_id, orden);
drop trigger if exists obra_visor_parcela on core.obras;
create trigger obra_visor_parcela after insert or update of geom_point, ncp_formatted, raw_ubicacion, m2_a_construir, m2_relevado
  on core.obras for each row when (new.source_file = 'carga_visor') execute function privado.obra_visor_parcela();


-- Obras de una parcela: busca por la nomenclatura de cada parcela del legajo
drop function if exists public.obras_de_parcela(text);
create function public.obras_de_parcela(p_ncp text)
returns table (legajo text, expediente text, fecha_visado date, tipo text, destino_uso text,
               propietario text, profesional text, constructor text, ubicacion text, m2_total numeric,
               coincidencia text, anio integer, estado text, parcelas_cantidad integer,
               m2_antecedente_vivienda numeric, m2_antecedente_local numeric,
               m2_relevado_vivienda numeric, m2_relevado_local numeric,
               m2_a_construir_vivienda numeric, m2_a_construir_local numeric,
               fos numeric, fot numeric, terreno numeric, observaciones text, condicion text)
language plpgsql security definer set search_path = '' as $$
declare
  r text := coalesce(public.mi_rol(), '');
  k1 text := left(p_ncp, 6) || substr(p_ncp, 10);
  k2 text := left(p_ncp, 6) || substr(p_ncp, 13);
  u1 boolean; u2 boolean;
begin
  if r not in ('admin', 'agente', 'profesional') then
    raise exception 'Sin permiso para consultar obras' using errcode = '42501';
  end if;
  if r in ('admin', 'agente') then
    insert into privado.consultas_log (user_id, email, tipo, clave)
      values (auth.uid(), auth.jwt() ->> 'email', 'obras_de_parcela', p_ncp);
  end if;
  select count(*) = 1 into u1 from privado.parcela_titular t where left(t.ncp, 6) || substr(t.ncp, 10) = k1;
  select count(*) = 1 into u2 from privado.parcela_titular t where left(t.ncp, 6) || substr(t.ncp, 13) = k2;
  return query
    select o.legajo_canonico, o.expediente, o.fecha_visado, o.tipo, o.destino_uso,
           case when r in ('admin', 'agente') then o.propietario end,
           o.profesional_proyecto, o.constructor, coalesce(p.ubicacion, o.raw_ubicacion),
           coalesce(p.m2_antecedente_vivienda, 0) + coalesce(p.m2_antecedente_local, 0)
             + coalesce(p.m2_relevado_vivienda, 0) + coalesce(p.m2_relevado_local, 0)
             + coalesce(p.m2_a_construir_vivienda, 0) + coalesce(p.m2_a_construir_local, 0),
           case when p.ncp_formatted = p_ncp then 'exacta' else 'aproximada' end,
           o.anio, o.estado, o.parcelas_cantidad,
           p.m2_antecedente_vivienda, p.m2_antecedente_local, p.m2_relevado_vivienda, p.m2_relevado_local,
           p.m2_a_construir_vivienda, p.m2_a_construir_local, p.fos, p.fot, p.terreno,
           case when r in ('admin', 'agente') then p.observaciones end, o.condicion
    from core.obras_parcelas p
    join core.obras o on o.id = p.obra_id
    where coalesce(o.tipo_registro, 'tramite') = 'tramite'
      and (p.ncp_formatted = p_ncp
       or (u1 and substr(p.ncp_formatted, 7, 3) = '000' and left(p.ncp_formatted, 6) || substr(p.ncp_formatted, 10) = k1)
       or (u2 and substr(p.ncp_formatted, 7, 6) = '000000' and left(p.ncp_formatted, 6) || substr(p.ncp_formatted, 13) = k2))
    order by o.fecha_visado desc nulls last, o.anio desc nulls last;
end $$;
revoke execute on function public.obras_de_parcela(text) from public, anon;
grant execute on function public.obras_de_parcela(text) to authenticated;

-- Capa del mapa: un punto por parcela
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
                    jsonb_build_array(round(extensions.st_x(p.geom_point)::numeric, 7),
                                      round(extensions.st_y(p.geom_point)::numeric, 7))),
      'properties', jsonb_strip_nulls(jsonb_build_object(
          'obra_id', o.id, 'parcela_id', p.id, 'parcela_orden', p.orden, 'parcelas_cantidad', o.parcelas_cantidad,
          'legajo_canonico', o.legajo_canonico, 'fecha_de_visado', o.fecha_visado,
          'ano', coalesce(o.anio, extract(year from o.fecha_visado)::int)::text,
          'estado', o.estado, 'calidad_registro', o.calidad_registro,
          'tipo', o.tipo, 'destino_uso', o.destino_uso, 'condicion', o.condicion,
          'relevamiento_o_existente', nullif(o.n_relevamiento, ''), 'proximo_a_inaugurar', nullif(o.n_prox_inaugurar, ''),
          'a_contruir_obra_nueva', nullif(o.n_a_construir, ''), 'ampliacion_de_obra_existente', nullif(o.n_ampliacion, ''),
          'proyectado_no_iniciado', nullif(o.n_proyectado, ''),
          'raw_ubicacion', coalesce(p.ubicacion, o.raw_ubicacion), 'zonificacion', coalesce(p.zonificacion, o.zonificacion),
          'ncp', p.ncp_formatted, 'ncp_formatted', p.ncp_formatted, 'partida_municipal', p.partida_municipal,
          'm_existentes_antecedente_vivienda', p.m2_antecedente_vivienda, 'm_existentes_antecedente_local', p.m2_antecedente_local,
          'm_existentes_relevados_vivienda', p.m2_relevado_vivienda, 'm_existentes_relevados_local', p.m2_relevado_local,
          'm_a_construir_vivienda', p.m2_a_construir_vivienda, 'm_a_construir_local', p.m2_a_construir_local,
          'm2_a_construir_total', nullif(coalesce(p.m2_a_construir_vivienda, 0) + coalesce(p.m2_a_construir_local, 0), 0),
          'm2_total', nullif(coalesce(p.m2_antecedente_vivienda, 0) + coalesce(p.m2_antecedente_local, 0)
                     + coalesce(p.m2_relevado_vivienda, 0) + coalesce(p.m2_relevado_local, 0)
                     + coalesce(p.m2_a_construir_vivienda, 0) + coalesce(p.m2_a_construir_local, 0), 0),
          'fos', p.fos, 'fot', p.fot,
          'fuente_datos', case o.calidad_registro when 'planilla' then 'Planilla de Obras Privadas'
                                                when 'indice_pdf' then 'Índice de legajos digitalizados (datos parciales)'
                                                else 'Carga desde el visor' end,
          'expediente', case when tecnico then o.expediente end,
          'profesional_proyecto', case when tecnico then o.profesional_proyecto end,
          'constructor', case when tecnico then o.constructor end,
          'propietario', case when interno then o.propietario end))))
    from core.obras_parcelas p join core.obras o on o.id = p.obra_id
    where p.geom_point is not null and coalesce(o.tipo_registro, 'tramite') = 'tramite'), '[]'::jsonb));
end $$;
revoke execute on function public.obras_mapa() from public;
grant execute on function public.obras_mapa() to anon, authenticated;

-- Búsqueda: con el detalle de cada parcela
drop function if exists public.obras_buscar(text, integer);
create function public.obras_buscar(p_q text default null, p_limite integer default 50)
returns table (
  id uuid, legajo text, expediente text, fecha_visado date, tipo text, destino_uso text,
  propietario text, profesional text, constructor text, ubicacion text, direccion_obra text,
  ncp text, zonificacion text, m2_a_construir numeric, m2_relevado numeric, m2_total numeric,
  lon double precision, lat double precision, origen text, actualizado_at timestamptz,
  planilla jsonb, anio integer, estado text, condicion text, m2_antecedente numeric, parcelas jsonb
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
           coalesce(o.calidad_registro, o.source_file), o.updated_at,
           (select jsonb_strip_nulls(jsonb_build_object(
              'manzana', p1.manzana, 'parcela', p1.parcela, 'ex_quinta', p1.ex_quinta, 'concesion', p1.concesion,
              'partida_municipal', p1.partida_municipal, 'partida_provincial', p1.partida_provincial,
              'plano_de_mensura', p1.plano_mensura, 'ubicacion_planilla', p1.ubicacion,
              'ubicado_por', p1.ubicado_por)) || coalesce(jsonb_build_object('nomenclatura', public.ncp_partes(p1.ncp_formatted)), '{}'::jsonb)
            from core.obras_parcelas p1 where p1.obra_id = o.id order by p1.orden limit 1),
           o.anio, o.estado, o.condicion, o.m2_antecedente,
           (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
              'id', p.id, 'orden', p.orden, 'ncp', p.ncp_formatted, 'partida_municipal', p.partida_municipal,
              'partida_provincial', p.partida_provincial, 'plano_mensura', p.plano_mensura, 'concesion', p.concesion,
              'ex_quinta', p.ex_quinta, 'manzana', p.manzana, 'parcela', p.parcela, 'ubicacion', p.ubicacion,
              'zonificacion', p.zonificacion,
              'm2_antecedente_vivienda', p.m2_antecedente_vivienda, 'm2_antecedente_local', p.m2_antecedente_local,
              'm2_relevado_vivienda', p.m2_relevado_vivienda, 'm2_relevado_local', p.m2_relevado_local,
              'm2_a_construir_vivienda', p.m2_a_construir_vivienda, 'm2_a_construir_local', p.m2_a_construir_local,
              'terreno', p.terreno, 'fos', p.fos, 'fot', p.fot, 'observaciones', p.observaciones,
              'lon', extensions.st_x(p.geom_point), 'lat', extensions.st_y(p.geom_point), 'ubicado_por', p.ubicado_por,
              'nomenclatura', public.ncp_partes(p.ncp_formatted))) order by p.orden), '[]'::jsonb)
            from core.obras_parcelas p where p.obra_id = o.id)
    from core.obras o
    where q is null
       or o.id::text = q
       or o.legajo_canonico = q
       or o.expediente ilike '%' || q || '%'
       or o.propietario ilike '%' || q || '%'
       or o.profesional_proyecto ilike '%' || q || '%'
       or o.constructor ilike '%' || q || '%'
       or o.raw_ubicacion ilike '%' || q || '%'
       or o.direccion_obra ilike '%' || q || '%'
       or exists (select 1 from core.obras_parcelas p where p.obra_id = o.id and
                  (p.ncp_formatted ilike '%' || q || '%' or p.partida_municipal = q or p.ubicacion ilike '%' || q || '%'))
       or (q = 'sin ubicar' and not exists (select 1 from core.obras_parcelas p where p.obra_id = o.id and p.geom_point is not null))
       or (q = 'en tramite' and o.estado = 'en_tramite')
    order by o.updated_at desc nulls last, o.fecha_visado desc nulls last
    limit greatest(1, least(coalesce(p_limite, 50), 500));
end $$;
revoke execute on function public.obras_buscar(text, integer) from public, anon;
grant execute on function public.obras_buscar(text, integer) to authenticated;

-- Ubicar una parcela (solo admin), con historial
create or replace function public.obra_parcela_ubicar(p_parcela_id uuid, p_ncp text, p_lon double precision,
                                                      p_lat double precision, p_motivo text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  p record;
  quien text := coalesce(auth.jwt() ->> 'email', 'desconocido');
  motivo text := coalesce(nullif(trim(p_motivo), ''), 'ubicación de parcela');
  v_ncp text := nullif(trim(p_ncp), '');
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede ubicar obras' using errcode = '42501';
  end if;
  if (p_lon is null) <> (p_lat is null) then raise exception 'Faltan coordenadas'; end if;
  if p_lon is not null and (p_lon not between -58.40 and -58.00 or p_lat not between -32.40 and -32.05) then
    raise exception 'La ubicación (%, %) está fuera de Colón', p_lat, p_lon;
  end if;
  if v_ncp is not null and v_ncp !~ '^[0-9]{16}--[0-9]{3}--$' then
    raise exception 'Nomenclatura con formato inválido: %', v_ncp;
  end if;
  select * into p from core.obras_parcelas where id = p_parcela_id for update;
  if not found then raise exception 'No existe la parcela'; end if;
  update core.obras_parcelas set
    ncp_formatted = coalesce(v_ncp, ncp_formatted),
    geom_point = case when p_lon is null then null else extensions.st_setsrid(extensions.st_makepoint(p_lon, p_lat), 4326) end,
    ubicado_por = 'manual: ' || quien, updated_at = now()
  where id = p_parcela_id;
  insert into core.obras_edit_log (obra_id, field_name, old_value, new_value, edited_by, reason) values
    (p.obra_id, 'parcela ' || p.orden || ': ubicación',
     coalesce(p.ncp_formatted, '') || case when p.geom_point is null then ' (sin punto)'
       else ' (' || round(extensions.st_y(p.geom_point)::numeric, 6) || ', ' || round(extensions.st_x(p.geom_point)::numeric, 6) || ')' end,
     coalesce(v_ncp, p.ncp_formatted, '') || case when p_lon is null then ' (sin punto)'
       else ' (' || round(p_lat::numeric, 6) || ', ' || round(p_lon::numeric, 6) || ')' end,
     quien, motivo);
  -- la obra toma el punto y la nomenclatura de su primera parcela con punto
  update core.obras o set
    geom_point = (select x.geom_point from core.obras_parcelas x where x.obra_id = o.id and x.geom_point is not null order by x.orden limit 1),
    ncp_formatted = (select x.ncp_formatted from core.obras_parcelas x where x.obra_id = o.id and x.ncp_formatted is not null order by x.orden limit 1),
    updated_at = now()
  where o.id = p.obra_id;
end $$;
revoke execute on function public.obra_parcela_ubicar(uuid, text, double precision, double precision, text) from public, anon;
grant execute on function public.obra_parcela_ubicar(uuid, text, double precision, double precision, text) to authenticated;

-- Tablero: superficies separadas; trámites en curso y antecedentes aparte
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
  with todas as (
    select x.*,
           case when coalesce(x.anio, extract(year from x.fecha_visado)::int) between 1950 and extract(year from now())::int + 1
                then coalesce(x.anio, extract(year from x.fecha_visado)::int) end as anio_ok,
           coalesce(nullif(lower(trim(x.destino_uso)), ''), 'sin dato') as destino,
           coalesce(nullif(trim(x.zonificacion), ''), 'sin dato') as zona,
           exists (select 1 from core.obras_parcelas p where p.obra_id = x.id and p.geom_point is not null) as ubicada
    from core.obras x
  ),
  o as (select * from todas where coalesce(tipo_registro, 'tramite') = 'tramite' and coalesce(estado, 'visado') <> 'en_tramite'),
  par as (select p.* from core.obras_parcelas p join o on o.id = p.obra_id)
  select jsonb_build_object(
    'actualizado', now(),
    'totales', (select jsonb_build_object(
        'obras', count(*),
        'con_punto', count(*) filter (where ubicada),
        'sin_punto', count(*) filter (where not ubicada),
        'con_ncp', count(*) filter (where ncp_formatted is not null),
        'ncp_en_catastro', count(*) filter (where exists (select 1 from privado.parcela_titular t where t.ncp = o.ncp_formatted)),
        'm2_total', round(coalesce(sum(coalesce(m2_a_construir, 0) + coalesce(m2_relevado, 0)), 0)),
        'm2_a_construir', round(coalesce(sum(m2_a_construir), 0)),
        'm2_relevado', round(coalesce(sum(m2_relevado), 0)),
        'm2_antecedente', round(coalesce(sum(m2_antecedente), 0)),
        'parcelas', (select count(*) from par),
        'multi_parcela', count(*) filter (where parcelas_cantidad > 1),
        'en_tramite', (select count(*) from todas where estado = 'en_tramite'),
        'antecedentes', (select count(*) from todas where tipo_registro = 'antecedente'),
        'indice_pdf', count(*) filter (where calidad_registro = 'indice_pdf'),
        'cargadas_visor', count(*) filter (where calidad_registro = 'carga_visor'),
        'anio_min', min(anio_ok), 'anio_max', max(anio_ok)) from o),
    'por_anio', (select coalesce(jsonb_agg(jsonb_build_object('anio', anio_ok, 'obras', n, 'm2', m2, 'm2_relevado', rel,
                   'm2_antecedente', ant) order by anio_ok), '[]')
       from (select anio_ok, count(*) n, round(coalesce(sum(m2_a_construir), 0)) m2, round(coalesce(sum(m2_relevado), 0)) rel,
                    round(coalesce(sum(m2_antecedente), 0)) ant
             from o where anio_ok is not null group by anio_ok) s),
    'por_destino', (select coalesce(jsonb_agg(jsonb_build_object('nombre', destino, 'obras', n, 'm2', m2) order by n desc), '[]')
       from (select destino, count(*) n, round(coalesce(sum(coalesce(m2_a_construir, 0) + coalesce(m2_relevado, 0)), 0)) m2
             from o group by destino order by n desc limit 12) s),
    'por_zona', (select coalesce(jsonb_agg(jsonb_build_object('nombre', zona, 'obras', n, 'm2', m2) order by n desc), '[]')
       from (select zona, count(*) n, round(coalesce(sum(coalesce(m2_a_construir, 0) + coalesce(m2_relevado, 0)), 0)) m2
             from o group by zona order by n desc limit 15) s),
    'por_origen', (select coalesce(jsonb_agg(jsonb_build_object('nombre', f, 'obras', n, 'sin_punto', sp) order by n desc), '[]')
       from (select case calidad_registro when 'planilla' then 'Planillas de Obras Privadas'
                                          when 'indice_pdf' then 'Índice de legajos digitalizados (parcial)'
                                          when 'carga_visor' then 'Carga desde el visor' else coalesce(source_file, 'otro') end f,
                    count(*) n, count(*) filter (where not ubicada) sp from o group by 1) s),
    'calidad', (select jsonb_build_object(
        'sin_fecha', count(*) filter (where fecha_visado is null),
        'fecha_dudosa', count(*) filter (where fecha_visado is not null and extract(year from fecha_visado) not between 1950 and extract(year from now()) + 1),
        'sin_legajo', count(*) filter (where legajo_canonico is null),
        'sin_ncp', count(*) filter (where ncp_formatted is null),
        'ncp_no_encontrada', count(*) filter (where ncp_formatted is not null and not exists (select 1 from privado.parcela_titular t where t.ncp = o.ncp_formatted)),
        'sin_m2', count(*) filter (where coalesce(m2_total, 0) = 0),
        'm2_mayor_5000', count(*) filter (where m2_total > 5000)) from o),
    'sin_ubicar', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'legajo', legajo_canonico, 'anio', anio_ok,
         'ubicacion', raw_ubicacion, 'ncp', ncp_formatted) order by fecha_visado desc nulls last), '[]')
       from (select * from o where not ubicada order by fecha_visado desc nulls last limit 60) s),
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

-- Posibles duplicados: compatible con la columna anio (los antecedentes no cuentan)
create or replace function privado.obras_duplicados_calc(p_limite integer)
returns table (clave text, criterio text, cantidad integer, obras jsonb)
language plpgsql stable set search_path = '' as $$
begin
  return query
  with base as (
    select o.*, coalesce(o.anio, extract(year from o.fecha_visado)::int) as anio_v,
           case when o.ncp_formatted ~ '^[0-9]{16}--[0-9]{3}--$' then substr(o.ncp_formatted, 13, 9) end as mz_pc
    from core.obras o
    where coalesce(o.tipo_registro, 'tramite') = 'tramite'
  ),
  grupos as (
    select 'Misma nomenclatura y fecha'::text as criterio, array_agg(b.id order by b.id) as ids
    from base b where b.ncp_formatted is not null and b.fecha_visado is not null
    group by b.ncp_formatted, b.fecha_visado
    having count(*) > 1 and count(distinct b.legajo_canonico) <= 1   -- legajos distintos = obras distintas
    union all
    select 'Mismo legajo, año, manzana y parcela', array_agg(b.id order by b.id)
    from base b where b.legajo_canonico is not null and b.anio_v is not null and b.mz_pc is not null
    group by b.legajo_canonico, b.anio_v, b.mz_pc having count(*) > 1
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

-- Resultado
select (select count(*) from core.obras where calidad_registro = 'planilla') as obras_de_planillas,
       (select count(*) from core.obras where calidad_registro = 'planilla' and parcelas_cantidad > 1) as con_varias_parcelas,
       (select count(*) from core.obras_parcelas p join core.obras o on o.id = p.obra_id where o.calidad_registro = 'planilla') as parcelas,
       (select count(*) from core.obras_parcelas p join core.obras o on o.id = p.obra_id
          where o.calidad_registro = 'planilla' and p.geom_point is not null) as parcelas_ubicadas,
       (select count(*) from core.obras_parcelas where ubicado_por = 'manual (versión anterior)') as puntos_manuales_recuperados,
       (select count(*) from core.obras where calidad_registro = 'indice_pdf') as del_indice_pdf,
       (select count(*) from core.obras where estado = 'en_tramite') as en_tramite;
