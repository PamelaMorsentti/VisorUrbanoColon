-- ═══════════════════════════════════════════════════════════════════════════════
-- Paso 2 de 2: fusionar core.obras_capa_import (5.819 puntos de la capa fija) con core.obras.
--   · Planillas 2020-2025: se vinculan con la obra existente (misma planilla y fila;
--     si no, mismo legajo y año) y se le carga el punto si no tenía.
--   · El resto (listado histórico, índice de PDF, 2026.xlsm): se agregan como obras.
-- No pisa ubicaciones ni datos ya corregidos. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

drop table if exists capa_tmp;
create temp table capa_tmp as
select i.*, i.datos::jsonb as d,
       nullif(i.lon, '')::double precision as x, nullif(i.lat, '')::double precision as y,
       case when i.fecha ~ '^\d{4}-\d{2}-\d{2}' then left(i.fecha, 10)::date end as f,
       null::uuid as obra_id
from core.obras_capa_import i;

-- 1) ya vinculadas en una corrida anterior
update capa_tmp c set obra_id = o.id from core.obras o where o.capa_clave = c.clave;

-- 2) planillas 2020-2025: misma planilla (año.csv) y fila
update capa_tmp c set obra_id = o.id
from core.obras o
where c.obra_id is null and c.fuente like '%capa 2020-2025%'
  and o.capa_clave is null and o.source_file = c.ano || '.csv' and o.source_row_number = c.source_row_number;

-- 3) mismo legajo y año (y fecha si ambas existen), única coincidencia, años 2020-2025
update capa_tmp c set obra_id = m.id
from (
  select c2.clave, min(o.id::text)::uuid as id, count(*) as n
  from capa_tmp c2
  join core.obras o on o.capa_clave is null and o.source_file ~ '^20(2[0-5])\.csv$'
   and o.legajo_canonico = nullif(c2.legajo, '')
   and extract(year from o.fecha_visado)::text = c2.ano
   and (c2.f is null or o.fecha_visado = c2.f)
  where c2.obra_id is null and c2.ano between '2020' and '2025'
  group by c2.clave
) m
where c.clave = m.clave and m.n = 1
  and not exists (select 1 from capa_tmp z where z.obra_id = m.id);

-- Evitar vincular dos puntos a la misma obra
update capa_tmp c set obra_id = null
where c.obra_id is not null and exists (
  select 1 from capa_tmp z where z.obra_id = c.obra_id and z.clave < c.clave);

-- Vincular: clave, datos de la capa y punto/nomenclatura solo si faltaban
update core.obras o set
  capa_clave = c.clave,
  datos_capa = c.d,
  geom_point = coalesce(o.geom_point,
                 case when c.x is not null then extensions.st_setsrid(extensions.st_makepoint(c.x, c.y), 4326) end),
  ncp_formatted = coalesce(o.ncp_formatted, nullif(c.ncp, '')),
  ncp = coalesce(o.ncp, nullif(c.ncp, '')),
  updated_at = now()
from capa_tmp c
where c.obra_id = o.id and o.capa_clave is distinct from c.clave;

-- Agregar las que no existían
insert into core.obras (legajo_canonico, expediente, fecha_visado, tipo, destino_uso, raw_ubicacion,
  ncp, ncp_formatted, zonificacion, m2_a_construir, m2_relevado, m2_total, geom_point,
  source_file, source_row_number, capa_clave, datos_capa)
select nullif(c.legajo, ''), nullif(c.d ->> 'expediente', ''), c.f,
       nullif(c.d ->> 'tipo', ''), nullif(c.d ->> 'destino_uso', ''), nullif(c.d ->> 'raw_ubicacion', ''),
       nullif(c.ncp, ''), nullif(c.ncp, ''), nullif(c.d ->> 'zonificacion', ''),
       nullif(coalesce(privado.m2_num(c.d ->> 'm_a_construir_vivienda'), 0) + coalesce(privado.m2_num(c.d ->> 'm_a_construir_local'), 0), 0),
       nullif(coalesce(privado.m2_num(c.d ->> 'm_existentes_relevados_vivienda'), 0) + coalesce(privado.m2_num(c.d ->> 'm_existentes_relevados_local'), 0), 0),
       nullif(coalesce(privado.m2_num(c.d ->> 'm_a_construir_vivienda'), 0) + coalesce(privado.m2_num(c.d ->> 'm_a_construir_local'), 0)
            + coalesce(privado.m2_num(c.d ->> 'm_existentes_relevados_vivienda'), 0) + coalesce(privado.m2_num(c.d ->> 'm_existentes_relevados_local'), 0)
            + coalesce(privado.m2_num(c.d ->> 'm_existentes_antecedente_vivienda'), 0) + coalesce(privado.m2_num(c.d ->> 'm_existentes_antecedente_local'), 0), 0),
       case when c.x is not null then extensions.st_setsrid(extensions.st_makepoint(c.x, c.y), 4326) end,
       'capa: ' || c.fuente, c.clave, c.clave, c.d
from capa_tmp c
where c.obra_id is null
  and not exists (select 1 from core.obras o where o.capa_clave = c.clave);

-- Resultado
select (select count(*) from core.obras_capa_import) as puntos_importados,
       (select count(*) from core.obras where capa_clave is not null and source_file not like 'capa: %') as vinculados_a_obras_existentes,
       (select count(*) from core.obras where source_file like 'capa: %') as obras_agregadas,
       (select count(*) from core.obras) as obras_total,
       (select count(*) from core.obras where geom_point is not null) as obras_con_punto;
