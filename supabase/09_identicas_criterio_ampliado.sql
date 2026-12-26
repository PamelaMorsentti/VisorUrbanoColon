-- ═══════════════════════════════════════════════════════════════════════════════
-- Copias idénticas, criterio ampliado (reemplaza las funciones de 08).
-- Diferencias que NO cuentan, porque son de escritura y no del dato:
--   · expediente: se compara su número ("mail, 578432" = "578432")
--   · nomenclatura: con o sin los dígitos de sección/grupo (0100010000480379 = 0100011010480379);
--     al fusionar queda la nomenclatura completa
--   · m²: diferencias de hasta 0,5 m² (162,35 = 162,34)
-- Siguen contando: m² distintos, otra parcela, otra fecha, otro legajo, propietarios o
-- profesionales distintos. Requiere 07 y 08. Se puede volver a correr.
-- ═══════════════════════════════════════════════════════════════════════════════

-- Número de expediente: solo sus dígitos ("mail, 578432" → 578432; "1234/2024" → 12342024).
create or replace function privado.exp_norm(t text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(regexp_replace(coalesce(t, ''), '[^0-9]', '', 'g'), ''), privado.txt_norm(t))
$$;
revoke all on function privado.exp_norm(text) from public, anon, authenticated;

drop function if exists privado.obras_grupos_identicos();
create function privado.obras_grupos_identicos()
returns table (clave text, conservar uuid, borrar uuid[], ncp_completa text)
language sql stable set search_path = '' as $$
  with g as (
    select d.clave, array(select (e ->> 'id')::uuid from jsonb_array_elements(d.obras) e) as ids
    from privado.obras_duplicados_calc(1000) d
  ),
  identicos as (
    select g.clave, g.ids,
           -- la nomenclatura más completa del grupo (con sección y grupo)
           (array_agg(o.ncp_formatted order by (substr(o.ncp_formatted, 7, 6) <> '000000') desc,
                                               (substr(o.ncp_formatted, 7, 3) <> '000') desc)
              filter (where o.ncp_formatted is not null))[1] as ncp_completa
    from g
    join core.obras o on o.id = any(g.ids)
    group by g.clave, g.ids
    having count(distinct privado.txt_norm(o.legajo_canonico)) <= 1
       and count(distinct o.fecha_visado) <= 1
       and count(distinct privado.txt_norm(o.raw_ubicacion)) <= 1
       -- nomenclatura: misma manzana y parcela; sección y grupo iguales donde ambas los tienen
       and count(distinct substr(o.ncp_formatted, 13)) <= 1
       and count(distinct nullif(substr(o.ncp_formatted, 7, 3), '000')) <= 1
       and count(distinct nullif(substr(o.ncp_formatted, 10, 3), '000')) <= 1
       and coalesce(max(o.m2_total) - min(o.m2_total), 0) <= 0.5
       and count(distinct privado.exp_norm(o.expediente)) <= 1
       and count(distinct privado.txt_norm(o.propietario)) <= 1
       and count(distinct privado.txt_norm(o.profesional_proyecto)) <= 1
       and count(distinct privado.txt_norm(o.constructor)) <= 1
  ),
  orden as (
    select i.clave, i.ncp_completa, o.id,
           row_number() over (partition by i.clave order by
             (o.propietario is not null) desc, (o.geom_point is not null) desc,
             (select count(*) from core.obras_edit_log l where l.obra_id = o.id) desc,
             (o.source_file not like 'capa: %') desc, o.updated_at desc, o.id) as n
    from identicos i join core.obras o on o.id = any(i.ids)
  )
  select clave, (array_agg(id) filter (where n = 1))[1], array_agg(id) filter (where n > 1), max(ncp_completa)
  from orden group by clave
$$;
revoke all on function privado.obras_grupos_identicos() from public, anon, authenticated;

create or replace function public.obras_fusionar_identicas()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  grupos integer := 0;
  borradas integer := 0;
  anterior text;
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede fusionar obras' using errcode = '42501';
  end if;
  for r in select * from privado.obras_grupos_identicos() loop
    perform public.obras_fusionar(r.conservar, r.borrar, 'copia idéntica (fusión en bloque)');
    -- dejar la nomenclatura completa (con sección y grupo) si la conservada la tenía incompleta
    select ncp_formatted into anterior from core.obras where id = r.conservar;
    if r.ncp_completa is not null and anterior is distinct from r.ncp_completa then
      update core.obras set ncp_formatted = r.ncp_completa, ncp = r.ncp_completa, updated_at = now()
        where id = r.conservar;
      insert into core.obras_edit_log (obra_id, field_name, old_value, new_value, edited_by, reason)
      values (r.conservar, 'ncp_formatted', anterior, r.ncp_completa,
              coalesce(auth.jwt() ->> 'email', 'desconocido'), 'nomenclatura completa de una copia (fusión en bloque)');
    end if;
    grupos := grupos + 1;
    borradas := borradas + cardinality(r.borrar);
  end loop;
  return jsonb_build_object('grupos', grupos, 'obras_borradas', borradas);
end $$;
revoke execute on function public.obras_fusionar_identicas() from public, anon;
grant execute on function public.obras_fusionar_identicas() to authenticated;

select count(*) as grupos_identicos, coalesce(sum(cardinality(borrar)), 0) as obras_que_se_borrarian
from privado.obras_grupos_identicos();
