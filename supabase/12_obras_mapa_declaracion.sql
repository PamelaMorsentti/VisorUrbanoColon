-- ==========================================================================
-- 12 — El cartel de la obra en el mapa muestra la Declaración
-- (Relevamiento / Obra nueva / Ampliación / Proyectada / Próx. a inaugurar),
-- tomada de las columnas marcadas en la planilla. Solo cambia obras_mapa().
-- Se puede correr más de una vez.
-- ==========================================================================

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

select 'listo: recargar el visor' as resultado;
