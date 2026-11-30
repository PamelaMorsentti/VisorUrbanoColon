# Supabase — usuarios, roles y datos reservados

Proyecto: `https://ouxbeprpqngnrtxktmof.supabase.co`

## Roles

| Rol | Cómo se obtiene | Qué puede hacer |
|---|---|---|
| **Visitante** | Sin cuenta | Ver y descargar solo los datos públicos del sitio (geometría, nomenclatura, superficie, zonificación, capas externas). |
| **Profesional** | Se registra en el visor y la administradora lo **aprueba** | Ver y descargar todo lo reservado (titulares, obras). No puede modificar nada. |
| **Administradora** | Script `0002` | Ver, crear, modificar, borrar y reemplazar todo. Aprobar, rechazar o suspender cuentas. |

Una cuenta nueva queda **pendiente** y no ve nada reservado hasta que se aprueba. Si se pasa a *rechazado* o *suspendido*, pierde el acceso al instante.

Las reglas están en la base de datos (Row Level Security), no en el navegador: aunque alguien lea el código del sitio, Supabase no le entrega datos sin una sesión aprobada.

## Instalación (una sola vez)

1. **Supabase → SQL Editor → New query**: pegar `migrations/0001_roles_y_datos_reservados.sql` completo → **Run**. Al final muestra todas las tablas con `rowsecurity = true`.
2. **Cargar los datos** (los CSV se entregan aparte, nunca se suben a GitHub): *Table Editor* → `parcelas_reservadas` → **Insert → Import data from CSV** → `parcelas_reservadas.csv`. Repetir con `obras_reservadas` y `obras_reservadas.csv`.
3. **Crear tu usuario**: *Authentication → Users → Add user* (con tu email y una contraseña fuerte, marcando *Auto Confirm User*).
4. **Hacerte administradora**: en `migrations/0002_designar_administradora.sql` poner tu email → pegar en SQL Editor → **Run**.

## Tablas

- `perfiles`: un registro por usuario (nombre, matrícula, colegio, rol, estado). Se crea solo al registrarse.
- `parcelas_reservadas`: titular de cada parcela. `Parcela.geojson` se vincula por `parcela_id` (= campo `ID`); `SuperP.geojson` por `ncp`.
- `obras_reservadas`: datos completos de obras privadas (columnas principales + `datos` con el registro original).
- `registro_accesos`: quién consultó o descargó qué y cuándo. Solo lo ve la administradora.

## Claves

- `sb_publishable_...` (clave pública): va en el sitio (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`). Es pública por diseño; la protección la dan las reglas.
- `sb_secret_...` / `service_role`: **nunca** en el sitio, en GitHub ni en el chat.

Probado el 29/11/2026 en PostgreSQL 16 con un entorno que simula Supabase: visitante y cuentas pendientes o suspendidas no ven nada; el profesional ve las 13.968 parcelas y las 201 obras, pero no puede modificar, borrar, insertar ni cambiarse el rol; la administradora puede todo.
