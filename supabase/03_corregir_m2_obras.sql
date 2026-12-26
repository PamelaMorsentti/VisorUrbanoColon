-- ═══════════════════════════════════════════════════════════════════════════════
-- Corrige m2_total de core.obras recalculándolo desde los textos originales
-- (core.obras_ingest_wide). El importador leía "556.045" como 556045 y unía
-- fórmulas como "132+116+27,3" en un solo número.
-- Reglas: un solo separador (punto o coma) = decimal; punto y coma juntos = el de
-- la derecha es decimal; varios puntos en grupos de 3 = miles; sumas y
-- operaciones simples (+ - * / paréntesis) se calculan.
-- Guarda los valores anteriores en privado.m2_correccion_respaldo (para revertir).
-- Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

create or replace function privado.m2_num(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  s text := regexp_replace(coalesce(p, ''), '\s+', '', 'g');
  expr text := '';
  tok text;
  res numeric;
begin
  s := regexp_replace(s, '(m2|m²|mts?|m)$', '', 'i');
  if s = '' or s ~ '^[-–]+$' then return 0; end if;
  if s !~ '^[0-9.,+\-*/()]+$' then
    s := regexp_replace(s, '[^0-9.,]', '', 'g');       -- texto con números sueltos
    if s = '' then return 0; end if;
  end if;
  -- normalizar cada número de la expresión
  for tok in select (regexp_matches(s, '[0-9.,]+|[+\-*/()]', 'g'))[1] loop
    if tok ~ '^[0-9.,]+$' then
      if tok ~ ',' and tok ~ '\.' then
        if strpos(reverse(tok), ',') < strpos(reverse(tok), '.') then
          tok := replace(replace(tok, '.', ''), ',', '.');
        else
          tok := replace(tok, ',', '');
        end if;
      elsif tok ~ '^[0-9]{1,3}(\.[0-9]{3}){2,}$' then
        tok := replace(tok, '.', '');
      elsif tok ~ '^[0-9]{1,3}(,[0-9]{3}){2,}$' then
        tok := replace(tok, ',', '');
      else
        tok := replace(tok, ',', '.');
        if tok ~ '\..*\.' then return null; end if;      -- ambiguo: no adivinar
      end if;
      if tok ~ '^\.' then tok := '0' || tok; end if;
      if tok ~ '\.$' then tok := tok || '0'; end if;
    end if;
    expr := expr || tok;
  end loop;
  if expr = '' then return 0; end if;
  begin
    execute 'select (' || expr || ')::numeric' into res;   -- solo dígitos y operadores
  exception when others then
    return null;
  end;
  return round(res, 2);
end $$;
revoke all on function privado.m2_num(text) from public, anon, authenticated;

create table if not exists privado.m2_correccion_respaldo (
  obra_id uuid primary key,
  m2_total_anterior numeric,
  m2_a_construir_anterior numeric,
  m2_relevado_anterior numeric,
  respaldado_at timestamptz not null default now()
);
alter table privado.m2_correccion_respaldo enable row level security;

drop table if exists m2_nuevo;
create temp table m2_nuevo as
select o.id,
       privado.m2_num(w.m2_a_construir_vivienda) + privado.m2_num(w.m2_a_construir_local) as construir,
       privado.m2_num(w.m2_existentes_relevados_vivienda) + privado.m2_num(w.m2_existentes_relevados_local) as relevado,
       privado.m2_num(w.m2_existentes_antecedente_vivienda) + privado.m2_num(w.m2_existentes_antecedente_local) as antecedente
from core.obras o
join lateral (
  select * from core.obras_ingest_wide w
  where w.source_file = o.source_file and w.source_row_number::text = o.source_row_number::text
  limit 1
) w on true;

insert into privado.m2_correccion_respaldo (obra_id, m2_total_anterior, m2_a_construir_anterior, m2_relevado_anterior)
select o.id, o.m2_total, o.m2_a_construir, o.m2_relevado
from core.obras o join m2_nuevo n on n.id = o.id
on conflict (obra_id) do nothing;

update core.obras o
set m2_a_construir = n.construir,
    m2_relevado    = n.relevado,
    m2_total       = n.construir + n.relevado + n.antecedente,
    updated_at     = now()
from m2_nuevo n
where n.id = o.id
  and n.construir is not null and n.relevado is not null and n.antecedente is not null
  and o.m2_total is distinct from n.construir + n.relevado + n.antecedente;

-- Resultado
select count(*) filter (where m2_total > 20000) as obras_mas_de_20000_m2,
       max(m2_total) as m2_maximo,
       (select count(*) from privado.m2_correccion_respaldo r
          join core.obras o2 on o2.id = r.obra_id
         where r.m2_total_anterior is distinct from o2.m2_total) as obras_corregidas,
       (select count(*) from m2_nuevo
         where construir is null or relevado is null or antecedente is null) as sin_corregir_revisar
from core.obras;

-- Para revertir:
-- update core.obras o set m2_total = r.m2_total_anterior, m2_a_construir = r.m2_a_construir_anterior,
--   m2_relevado = r.m2_relevado_anterior from privado.m2_correccion_respaldo r where r.obra_id = o.id;
