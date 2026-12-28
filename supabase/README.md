# Acceso por roles (Supabase)

Proyecto Supabase: `ouxbeprpqngnrtxktmof`.

## Qué protege y cómo

| Dónde están los datos | Quién los ve |
|---|---|
| Archivos del visor (`public/data`, repositorio) | Cualquiera. Ya no contienen nombres de personas. |
| `privado.parcela_titular` (titulares de parcelas) | admin y agente, solo mediante `titular_parcela(ncp)` |
| `core.obras` (incluye propietario) | profesional ve la obra **sin** propietario; admin y agente la ven completa, mediante `obras_de_parcela(ncp)` |
| `privado.consultas_log` | admin (`admin_consultas()`); registra cada consulta de datos personales |

Los esquemas `privado` y `core` no son accesibles desde la API pública: no se pueden
leer con la clave publicable ni con un usuario común. Solo se accede a través de las
funciones, que verifican el rol en `public.perfiles` antes de devolver nada.
El rol **no se puede elegir desde el navegador**: lo asigna un administrador.

## Puesta en marcha

1. **Authentication → Sign In / Providers**: Email activado, *Allow new users to sign up* desactivado.
2. **SQL Editor → New query**: pegar `01_acceso_por_roles.sql` y *Run*. Se puede volver a correr.
3. **Authentication → Users → Add user → Create new user**: correo y contraseña, marcar *Auto Confirm User*.
4. Asignar el primer administrador en **SQL Editor**:
   ```sql
   update public.perfiles set rol = 'admin', nombre = 'Fernando Cabral'
   where email = 'tu-correo@ejemplo.com';
   ```
5. Otros usuarios: crearlos igual (paso 3) y, ya logueado como admin, o desde SQL Editor:
   ```sql
   update public.perfiles set rol = 'agente' where email = 'agente@colon.gov.ar';
   -- roles: 'admin' | 'agente' | 'profesional' ; para dar de baja: set activo = false
   ```
6. Cargar titulares: **Table Editor → esquema `privado` → `parcela_titular` → Insert → Import data from CSV**
   con el archivo generado por `scripts/privacidad/exportar_titulares.py` (nunca subirlo al repositorio).

## Variables del visor (opcionales)

El visor ya trae la URL y la clave publicable del proyecto. Para otro proyecto, definir en
Netlify `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (clave **publicable**).
La clave secreta (`sb_secret_…` / `service_role`) y la contraseña de la base nunca van al
visor ni al repositorio.

## Gestión de obras (`04_obras_gestion_admin.sql`)

Pantalla del visor: menú del usuario → **Gestión de obras** (`/admin/obras`).

| Acción | admin | agente | profesional / visitante |
|---|---|---|---|
| Buscar y ver obras (con propietario) | sí | sí | no |
| Ver historial de cambios | sí | sí | no |
| Cargar, modificar, borrar | **sí** | no | no |

- Cada cambio queda en `core.obras_edit_log` (campo, valor anterior y nuevo, correo, motivo).
- Cada borrado guarda la obra completa (con su historial) en `privado.obras_borradas`.
- Las obras cargadas desde el visor (`source_file = 'carga_visor'`) se suman a la capa de obras
  del mapa para los usuarios con rol.

## Capa de obras en vivo y tablero (`05` y `06`)

1. `05_capa_obras_en_base.sql`: columnas nuevas en `core.obras`, tabla `core.obras_capa_import`,
   funciones `obras_mapa()` (capa del mapa), `tablero_obras()` y `obras_buscar()` con datos de planilla.
2. Importar `obras_capa_import.csv` (generado con `scripts/obras/exportar_capa_obras_csv.py`) en
   **Table Editor → core → obras_capa_import → Import data from CSV**.
3. `06_capa_obras_fusionar.sql`: vincula los puntos con las obras existentes y agrega las históricas.

Desde entonces el mapa lee las obras de Supabase (una descarga por visita, caché de 10 minutos);
si la base no responde, usa el archivo fijo `public/data/planos/obras-*.geojson` como respaldo.
El tablero está en `/admin/tablero` (admin y agente).

## Posibles duplicados (`07_obras_duplicados.sql`)

Gestión de obras → **Posibles duplicados** (también desde el tablero). Grupos por misma nomenclatura y
fecha sin legajos distintos, o mismo legajo, año, manzana y parcela. El admin elige qué obra conservar:
**Fusionar** completa sus campos vacíos con los de las otras y borra las otras (respaldo en
`privado.obras_borradas`, cambios en el historial). **No es duplicado** oculta el grupo.

### Fusión en bloque de copias idénticas (`08_obras_fusionar_identicas.sql`)

Botón **Fusionar todas las copias idénticas** en Posibles duplicados (solo admin). Solo actúa sobre grupos
cuyas obras no se contradicen en legajo, fecha, ubicación, nomenclatura, m² y expediente (un dato vacío no cuenta), sin
propietarios/profesionales/constructores distintos. Conserva la copia con más datos y borra las otras con respaldo.
`09_identicas_criterio_ampliado.sql` amplía el criterio: expediente comparado por sus dígitos, nomenclatura
con o sin sección/grupo (queda la completa) y m² con hasta 0,5 m² de diferencia.

## Obras por parcela desde las planillas (`10` y `11`)

Las planillas de Obras Privadas registran un legajo en una o varias filas: una por parcela, con sus
partidas, superficies (antecedente / relevada / a construir, vivienda y local), FOS, FOT y observaciones.
Las celdas del legajo (legajo, expediente, ingreso, condición, fecha de visado) están combinadas.

1. `scripts/obras/exportar_planillas.py CARPETA_EXCEL SALIDA` lee `LISTADO PLANOS-DICIEMBRE-2024.xlsx`
   (1975–2024) y `LISTADO PLANOS-DICIEMBRE-2026.xlsm` (2025, 2026, Observados) y genera
   `planilla_obras.csv` y `planilla_parcelas.csv` (con datos personales: fuera del repositorio).
   Agrupa filas por celdas combinadas o por filas de continuación sin combinar; corrige partidas que
   Excel guardó como decimales (5,961 → 5961); omite filas de legajos reservados sin datos; marca
   "ANTECEDENTE" como antecedente (no es obra nueva) y Observados como en trámite; ubica cada parcela
   por partida municipal (OBJETO), grupo + manzana + parcela o manzana + parcela.
2. `10_obras_por_parcela_estructura.sql`: columnas nuevas en `core.obras`, tabla `core.obras_parcelas`
   y tablas de importación.
3. Importar los dos CSV en `core.planilla_obras_import` y `core.planilla_parcelas_import`.
4. `11_obras_por_parcela_cargar.sql`: respalda todo (`privado.obras_respaldo_20261227`), reemplaza las
   obras de planillas y listados, conserva las del visor y las del índice de PDF que las planillas no
   tienen, recupera los puntos corregidos a mano y actualiza mapa, ficha, búsqueda y tablero.
   La segunda corrida no borra nada.

Estadísticas: superficie nueva = a construir; relevada = existente regularizada; con antecedente se
muestra aparte y no se suma (ya estaba aprobada). Trámites en curso y antecedentes no cuentan como visados.

## 13 — Actualizar parcelas
`13_parcelas_vinculos.sql` crea `parcelas_vinculos(ncps)` (solo administrador): cuántos titulares y obras
guardados tiene cada nomenclatura. La pantalla **Actualizar parcelas** (menú de la administradora) la usa
para avisar qué datos quedarían sin parcela antes de publicar una capa nueva.
