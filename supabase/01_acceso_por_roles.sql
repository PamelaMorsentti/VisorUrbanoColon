-- ═══════════════════════════════════════════════════════════════════════════════
-- Visor Urbano Colón — acceso por roles a los datos sensibles
-- Pegar completo en Supabase → SQL Editor → New query → Run. Se puede volver a correr.
--
-- Roles: admin (todo + usuarios) · agente (personal municipal: titulares y propietarios)
--        profesional (datos técnicos de obras, sin propietario) · sin rol = visitante
-- Los datos sensibles no se exponen como tablas: solo se leen con funciones que
-- verifican el rol del usuario autenticado y registran cada consulta.
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1 · Perfiles de usuario ──────────────────────────────────────────────────────
create table if not exists public.perfiles (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  email          text,
  nombre         text,
  rol            text check (rol in ('admin', 'agente', 'profesional')),
  activo         boolean not null default true,
  creado_at      timestamptz not null default now(),
  actualizado_at timestamptz not null default now()
);
alter table public.perfiles enable row level security;

create or replace function public.mi_rol() returns text
language sql stable security definer set search_path = '' as $$
  select p.rol from public.perfiles p where p.user_id = auth.uid() and p.activo
$$;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.mi_rol() = 'admin', false)
$$;

drop policy if exists perfiles_leer on public.perfiles;
create policy perfiles_leer on public.perfiles for select to authenticated
  using (user_id = auth.uid() or public.es_admin());
drop policy if exists perfiles_admin_modifica on public.perfiles;
create policy perfiles_admin_modifica on public.perfiles for update to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.perfiles from anon;
grant select, update on public.perfiles to authenticated;

-- Cada usuario nuevo (creado por la administración) recibe un perfil sin rol.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (user_id, email) values (new.id, new.email)
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();
insert into public.perfiles (user_id, email) select id, email from auth.users
  on conflict (user_id) do nothing;

-- 2 · Datos privados (no expuestos por la API) ────────────────────────────────
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.parcela_titular (
  ncp               text primary key,
  nombre            text,
  titularidad_clase text,
  fuente            text,
  actualizado_at    timestamptz not null default now()
);
alter table privado.parcela_titular enable row level security;

create table if not exists privado.consultas_log (
  id            bigserial primary key,
  user_id       uuid,
  email         text,
  tipo          text not null,
  clave         text,
  consultado_at timestamptz not null default now()
);
alter table privado.consultas_log enable row level security;

-- Las tablas de obras (esquema core) quedan cerradas para la API pública.
revoke all on schema core from anon, authenticated;
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'core' loop
    execute format('alter table core.%I enable row level security', t.tablename);
  end loop;
end $$;

-- 3 · Consultas permitidas ────────────────────────────────────────────────────
create or replace function public.titular_parcela(p_ncp text)
returns table (ncp text, nombre text, titularidad_clase text, fuente text)
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.mi_rol(), '') not in ('admin', 'agente') then
    raise exception 'Sin permiso para consultar titulares' using errcode = '42501';
  end if;
  insert into privado.consultas_log (user_id, email, tipo, clave)
    values (auth.uid(), auth.jwt() ->> 'email', 'titular_parcela', p_ncp);
  return query
    select t.ncp, t.nombre, t.titularidad_clase, t.fuente
    from privado.parcela_titular t where t.ncp = p_ncp;
end $$;

create or replace function public.obras_de_parcela(p_ncp text)
returns table (legajo text, expediente text, fecha_visado date, tipo text, destino_uso text,
               propietario text, profesional text, constructor text, ubicacion text, m2_total numeric)
language plpgsql security definer set search_path = '' as $$
declare r text := coalesce(public.mi_rol(), '');
begin
  if r not in ('admin', 'agente', 'profesional') then
    raise exception 'Sin permiso para consultar obras' using errcode = '42501';
  end if;
  if r in ('admin', 'agente') then
    insert into privado.consultas_log (user_id, email, tipo, clave)
      values (auth.uid(), auth.jwt() ->> 'email', 'obras_de_parcela', p_ncp);
  end if;
  return query
    select o.legajo_canonico, o.expediente, o.fecha_visado, o.tipo, o.destino_uso,
           case when r in ('admin', 'agente') then o.propietario end,
           o.profesional_proyecto, o.constructor, o.raw_ubicacion, o.m2_total
    from core.obras o
    where o.ncp = p_ncp or o.ncp_formatted = p_ncp
    order by o.fecha_visado desc nulls last;
end $$;

-- 4 · Administración de usuarios (solo admin) ─────────────────────────────────
create or replace function public.admin_perfiles()
returns setof public.perfiles
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores' using errcode = '42501'; end if;
  return query select * from public.perfiles order by email;
end $$;

create or replace function public.admin_set_rol(p_email text, p_rol text, p_activo boolean default true)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores' using errcode = '42501'; end if;
  if p_rol is not null and p_rol not in ('admin', 'agente', 'profesional') then
    raise exception 'Rol inválido: %', p_rol;
  end if;
  update public.perfiles set rol = p_rol, activo = p_activo, actualizado_at = now()
    where lower(email) = lower(p_email);
  if not found then raise exception 'No existe un usuario con el correo %', p_email; end if;
end $$;

create or replace function public.admin_consultas(p_limite integer default 200)
returns table (id bigint, email text, tipo text, clave text, consultado_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Solo administradores' using errcode = '42501'; end if;
  return query
    select c.id, c.email, c.tipo, c.clave, c.consultado_at
    from privado.consultas_log c order by c.consultado_at desc limit p_limite;
end $$;

-- 5 · Permisos de ejecución: nada para visitantes anónimos ────────────────────
revoke execute on function public.mi_rol(), public.es_admin(), public.titular_parcela(text),
  public.obras_de_parcela(text), public.admin_perfiles(), public.admin_set_rol(text, text, boolean),
  public.admin_consultas(integer), public.crear_perfil() from public, anon;
grant execute on function public.mi_rol(), public.es_admin(), public.titular_parcela(text),
  public.obras_de_parcela(text), public.admin_perfiles(), public.admin_set_rol(text, text, boolean),
  public.admin_consultas(integer) to authenticated;
