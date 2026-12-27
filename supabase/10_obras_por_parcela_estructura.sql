-- ═══════════════════════════════════════════════════════════════════════════════
-- Paso 1 de 2 — Obras con varias parcelas y balance de superficies completo.
-- Un legajo (core.obras) puede tener varias parcelas (core.obras_parcelas): cada una con
-- su nomenclatura, partidas, superficies, FOS/FOT, observaciones y punto en el mapa.
-- Superficies separadas: con antecedente, relevadas y a construir, cada una vivienda / local.
-- Crea las tablas de importación vacías. Después: importar los dos CSV y correr 11.
-- Requiere 01 a 09. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

alter table core.obras
  add column if not exists anio integer,
  add column if not exists estado text,               -- visado | sin_fecha_visado | en_tramite
  add column if not exists tipo_registro text,        -- tramite | antecedente
  add column if not exists calidad_registro text,     -- planilla | indice_pdf | carga_visor
  add column if not exists ingreso date,
  add column if not exists condicion text,
  add column if not exists final_obra date,
  add column if not exists establecimiento text,
  add column if not exists estructura text,
  add column if not exists categoria text,
  add column if not exists categoria_hotelera text,
  add column if not exists monto numeric,
  add column if not exists derechos numeric,
  add column if not exists avance text,
  add column if not exists n_relevamiento text,
  add column if not exists n_prox_inaugurar text,
  add column if not exists n_a_construir text,
  add column if not exists n_ampliacion text,
  add column if not exists n_proyectado text,
  add column if not exists parcelas_cantidad integer,
  add column if not exists m2_antecedente numeric,
  add column if not exists m2_antecedente_vivienda numeric,
  add column if not exists m2_antecedente_local numeric,
  add column if not exists m2_relevado_vivienda numeric,
  add column if not exists m2_relevado_local numeric,
  add column if not exists m2_a_construir_vivienda numeric,
  add column if not exists m2_a_construir_local numeric,
  add column if not exists planilla_clave text;
create unique index if not exists obras_planilla_clave_uq on core.obras (planilla_clave);

create table if not exists core.obras_parcelas (
  id                       uuid primary key default gen_random_uuid(),
  obra_id                  uuid not null references core.obras(id) on delete cascade,
  orden                    integer not null default 1,
  fila                     integer,
  plano_mensura            text,
  partida_provincial       text,
  partida_municipal        text,
  concesion                text,
  ex_quinta                text,
  manzana                  text,
  parcela                  text,
  zonificacion             text,
  ubicacion                text,
  m2_antecedente_vivienda  numeric,
  m2_antecedente_local     numeric,
  m2_relevado_vivienda     numeric,
  m2_relevado_local        numeric,
  m2_a_construir_vivienda  numeric,
  m2_a_construir_local     numeric,
  habitaciones_existente   numeric,
  habitaciones_nuevo       numeric,
  locales_existente        numeric,
  locales_nuevo            numeric,
  plazas_existente         numeric,
  plazas_nuevo             numeric,
  terreno                  numeric,
  fos                      numeric,
  fot                      numeric,
  observaciones            text,
  continuacion_sin_combinar boolean not null default false,
  ncp_formatted            text,
  geom_point               extensions.geometry,
  ubicado_por              text,
  datos                    jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists obras_parcelas_obra_idx on core.obras_parcelas (obra_id, orden);
create index if not exists obras_parcelas_ncp_idx on core.obras_parcelas (ncp_formatted);
alter table core.obras_parcelas enable row level security;

-- Tablas de importación (todo texto; se cargan desde el panel con los CSV)
create table if not exists core.planilla_obras_import (
  clave text primary key, fuente text, hoja text, anio text, estado text, tipo_registro text, legajo text,
  expediente text, ingreso text, condicion text, fecha_visado text, final_obra text, propietario text,
  establecimiento text, profesional text, direccion_obra text, estructura text, constructor text, tipo text,
  categoria text, categoria_hotelera text, monto text, derechos text, avance text, n_relevamiento text,
  n_prox_inaugurar text, n_a_construir text, n_ampliacion text, n_proyectado text, parcelas text,
  fila_desde text, fila_hasta text
);
create table if not exists core.planilla_parcelas_import (
  obra_clave text, orden text, fila text, plano_mensura text, partida_provincial text, partida_municipal text,
  concesion text, ex_quinta text, manzana text, parcela text, zonificacion text, ubicacion text,
  m2_antecedente_vivienda text, m2_antecedente_local text, m2_relevado_vivienda text, m2_relevado_local text,
  m2_a_construir_vivienda text, m2_a_construir_local text, habitaciones_existente text, habitaciones_nuevo text,
  locales_existente text, locales_nuevo text, plazas_existente text, plazas_nuevo text, terreno text, fos text,
  fot text, observaciones text, continuacion_sin_combinar text, ncp text, lon text, lat text, ubicado_por text,
  datos text,
  primary key (obra_clave, orden)
);
alter table core.planilla_obras_import enable row level security;
alter table core.planilla_parcelas_import enable row level security;

select 'listo: importar planilla_obras.csv y planilla_parcelas.csv y correr 11' as siguiente_paso;
