-- =====================================================================
-- Visor Urbano Colón — Etapa 1: usuarios, roles y datos reservados
-- Pegar COMPLETO en Supabase → SQL Editor → Run. Se puede correr más de
-- una vez sin romper nada (idempotente).
--
-- Roles:
--   visitante   : sin cuenta. Solo ve los archivos públicos del sitio
--                 (no hace falta nada en la base).
--   profesional : cuenta aprobada por la administradora. Ve y descarga
--                 todo lo reservado. No modifica nada.
--   admin       : ve, crea, modifica y borra todo; aprueba cuentas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Blindar las tablas que ya existan en el esquema public
--    (las que creó Drizzle para la API local). Con RLS activado y sin
--    políticas, la clave pública NO puede leerlas ni escribirlas por la
--    API REST de Supabase. La API Express no se ve afectada porque se
--    conecta como dueño de las tablas.
-- ---------------------------------------------------------------------
do $$
declare t record;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 1. Perfiles de usuario
-- ---------------------------------------------------------------------
create table if not exists public.perfiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  email         text not null,
  nombre        text,
  matricula     text,
  colegio       text,
  telefono      text,
  rol           text not null default 'profesional'
                check (rol in ('admin', 'profesional')),
  estado        text not null default 'pendiente'
                check (estado in ('pendiente', 'aprobado', 'rechazado', 'suspendido')),
  acepto_terminos_en timestamptz,
  creado_en     timestamptz not null default now(),
  revisado_en   timestamptz,
  revisado_por  uuid references auth.users (id)
);
alter table public.perfiles enable row level security;

-- Al registrarse alguien, se crea su perfil en estado "pendiente".
-- Los datos extra vienen del formulario de registro (user_metadata).
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfiles (id, email, nombre, matricula, colegio, telefono, acepto_terminos_en)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'nombre',
    new.raw_user_meta_data ->> 'matricula',
    new.raw_user_meta_data ->> 'colegio',
    new.raw_user_meta_data ->> 'telefono',
    case when (new.raw_user_meta_data ->> 'acepta_terminos') = 'true' then now() end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo_usuario();

-- ---------------------------------------------------------------------
-- 2. Funciones de permiso (las usan todas las reglas)
-- ---------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and rol = 'admin' and estado = 'aprobado'
  );
$$;

create or replace function public.puede_ver_reservado()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.perfiles
    where id = auth.uid() and estado = 'aprobado' and rol in ('admin', 'profesional')
  );
$$;

-- Reglas de perfiles:
--  * cada usuario ve SOLO su propio perfil;
--  * la admin ve y modifica todos (aprobar, rechazar, suspender, cambiar rol);
--  * nadie puede cambiarse el rol o el estado a sí mismo.
drop policy if exists "perfil propio: ver" on public.perfiles;
create policy "perfil propio: ver" on public.perfiles
  for select to authenticated using (id = auth.uid() or public.es_admin());

drop policy if exists "admin: modificar perfiles" on public.perfiles;
create policy "admin: modificar perfiles" on public.perfiles
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "admin: borrar perfiles" on public.perfiles;
create policy "admin: borrar perfiles" on public.perfiles
  for delete to authenticated using (public.es_admin());

-- ---------------------------------------------------------------------
-- 3. Datos reservados de parcelas (titular)
--    Parcela.geojson se vincula por su campo ID (parcela_id).
--    SuperP.geojson no tiene ID: se vincula por NCP.
-- ---------------------------------------------------------------------
create table if not exists public.parcelas_reservadas (
  id            bigint generated always as identity primary key,
  origen        text not null default 'Parcela' check (origen in ('Parcela', 'SuperP')),
  parcela_id    integer,
  ncp           text,
  titular       text,
  actualizado_en timestamptz not null default now()
);
create unique index if not exists parcelas_reservadas_parcela_uidx
  on public.parcelas_reservadas (origen, parcela_id) where parcela_id is not null;
create index if not exists parcelas_reservadas_ncp_idx on public.parcelas_reservadas (ncp);
alter table public.parcelas_reservadas enable row level security;

-- ---------------------------------------------------------------------
-- 4. Datos reservados de obras privadas
--    datos = todas las columnas del registro original (jsonb)
-- ---------------------------------------------------------------------
create table if not exists public.obras_reservadas (
  id                 bigint generated always as identity primary key,
  legajo             text,
  expediente         text,
  ano                integer,
  ncp                text,
  propietario        text,
  establecimiento    text,
  profesional_proyecto text,
  direccion_de_obra  text,
  estructura         text,
  constructor        text,
  lon                double precision,
  lat                double precision,
  datos              jsonb not null default '{}'::jsonb,
  actualizado_en     timestamptz not null default now()
);
create index if not exists obras_reservadas_ncp_idx on public.obras_reservadas (ncp);
create index if not exists obras_reservadas_exp_idx on public.obras_reservadas (expediente);
alter table public.obras_reservadas enable row level security;

-- Reglas comunes a los datos reservados:
--  * ver/descargar: profesional aprobado o admin;
--  * crear/modificar/borrar: solo admin;
--  * visitantes (sin sesión): nada.
do $$
declare t text;
begin
  foreach t in array array['parcelas_reservadas', 'obras_reservadas'] loop
    execute format('drop policy if exists "reservado: ver" on public.%I', t);
    execute format('create policy "reservado: ver" on public.%I for select to authenticated using (public.puede_ver_reservado())', t);
    execute format('drop policy if exists "admin: crear" on public.%I', t);
    execute format('create policy "admin: crear" on public.%I for insert to authenticated with check (public.es_admin())', t);
    execute format('drop policy if exists "admin: modificar" on public.%I', t);
    execute format('create policy "admin: modificar" on public.%I for update to authenticated using (public.es_admin()) with check (public.es_admin())', t);
    execute format('drop policy if exists "admin: borrar" on public.%I', t);
    execute format('create policy "admin: borrar" on public.%I for delete to authenticated using (public.es_admin())', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. Registro de accesos (auditoría: quién consultó o descargó qué)
-- ---------------------------------------------------------------------
create table if not exists public.registro_accesos (
  id         bigint generated always as identity primary key,
  usuario    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  accion     text not null check (accion in ('consulta', 'descarga', 'login')),
  recurso    text not null,
  detalle    jsonb not null default '{}'::jsonb,
  creado_en  timestamptz not null default now()
);
create index if not exists registro_accesos_usuario_idx on public.registro_accesos (usuario, creado_en desc);
alter table public.registro_accesos enable row level security;

drop policy if exists "registrar acceso propio" on public.registro_accesos;
create policy "registrar acceso propio" on public.registro_accesos
  for insert to authenticated with check (usuario = auth.uid());

drop policy if exists "admin: ver registro" on public.registro_accesos;
create policy "admin: ver registro" on public.registro_accesos
  for select to authenticated using (public.es_admin());

revoke all on public.registro_accesos from anon;
revoke all on public.perfiles from anon;

-- ---------------------------------------------------------------------
-- 6. Verificación (debería listar todas las tablas con rowsecurity = true)
-- ---------------------------------------------------------------------
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
