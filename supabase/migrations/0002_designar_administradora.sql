-- =====================================================================
-- Visor Urbano Colón — Designar a la administradora
-- 1) Primero registrate en el visor (o en Supabase → Authentication →
--    Add user) con TU email.
-- 2) Reemplazá el email de abajo por el tuyo y corré este script en
--    Supabase → SQL Editor. Solo hace falta una vez.
-- =====================================================================
update public.perfiles
set rol = 'admin',
    estado = 'aprobado',
    revisado_en = now()
where lower(email) = lower('TU-EMAIL@ejemplo.com');

-- Verificación: debería mostrar tu email con rol admin y estado aprobado.
select email, rol, estado from public.perfiles where rol = 'admin';
