# Módulo Arbolado Urbano (incorporado desde Replit)

Inventario digital del arbolado urbano de Colón (E.R.). Viene del proyecto de Replit
`@PamelaMorsentti/Colon-Catastro`, trabajado en julio de 2026 y descargado el 15/12/2026.

Está guardado como **módulo aparte**. No forma parte todavía del workspace pnpm
(`artifacts/*`, `lib/*`), así que **no cambia nada del visor actual**: no altera el build,
la base de datos ni el sitio publicado en Netlify. La idea es integrarlo de a poco.

## Qué aporta (no existía en el visor)

El visor ya tiene la capa `arbol.geojson`, con 5115 copas del SHP municipal, pero solo
para verla. Este módulo suma la **gestión** de esos árboles:

- Tablero con estadísticas: total, por estado sanitario, por especie y por fuente del dato.
- Mapa con marcadores coloreados por estado sanitario (bueno / regular / malo) y filtros.
- Tabla de inventario paginada, con búsqueda.
- Alta manual de árboles, eligiendo el punto en el mapa, y edición de cada ficha.
- Cola de validación para los árboles detectados automáticamente (`borrador = true`).
- Detección automática:
  - `POST /api/deteccion/osm`: importa árboles de OpenStreetMap (Overpass) dentro de un bbox.
  - `POST /api/deteccion/vision`: detecta copas en teselas satelitales con Gemini Vision.
- `POST /api/arboles/:id/identificar-especie`: sugiere la especie con IA a partir de una foto.
- Asignación automática de la parcela (NCP) a cada árbol, por punto en polígono.
- `GET /api/arboles/geojson`: exportación GeoJSON lista para QGIS.
- Fotos por árbol (tabla `imagenes`, con tipo aérea o calle).

## Contenido

| Carpeta | Qué hay | Destino al integrarlo |
|---|---|---|
| `db/schema/` | Tablas `arbolado`, `imagenes` y `parcelas` (Drizzle) | `lib/db/src/schema/` + una línea `export * from` en `index.ts` |
| `api/routes/` | `arboles.ts`, `especies.ts`, `deteccion.ts` | `artifacts/api-server/src/routes/` + registrarlas en `routes/index.ts`, dentro del bloque `DATABASE_URL` |
| `api/lib/` | `parcelas-cache.ts` (punto en parcela) | `artifacts/api-server/src/lib/` |
| `api-spec/` | `openapi.yaml` propio del arbolado | Unir con el spec del visor o dejarlo aparte |
| `api-client/` | Hooks React Query generados por Orval para ese spec | Volver a generarlos después de unir el spec |
| `frontend/` | App React + Vite + Tailwind + shadcn + react-leaflet | `artifacts/arbolado-urbano/`, o como sección/panel dentro de `colon-3d` |
| `docs/` | Pedido original del sistema y notas de Replit | Referencia |

## Antes de publicarlo

1. **Permisos.** En Replit, los endpoints de escritura (POST, PATCH, DELETE) eran públicos.
   Al integrarlo hay que ponerles el mismo control de roles del visor:
   escribir solo administradora; profesional y visitante, solo lectura.
2. **Datos personales.** Se sacó la columna `nombre` (titular) del esquema `parcelas`.
   No se trajeron las rutas `/api/parcelas` ni `/api/calles` ni los SHP de Replit,
   porque eran iguales a `attached_assets/SHP Octubre2025` (Parcela idéntica byte a byte;
   Calle más vieja, con 2512 tramos contra 2832) y exponían titulares.
   En `frontend/src/pages/InteractiveMap.tsx` hay que apuntar esas dos capas a
   `/data/Parcela.geojson` y `/data/Calle.geojson` del visor, que ya están limpias,
   y quitar la fila "Nombre" del popup (línea 82).
3. **Claves.** La detección por imágenes y la identificación de especies usan
   `GEMINI_API_KEY` (paquete `@google/generative-ai`). Va como variable de entorno del
   servidor, nunca en el repo.
4. **Base de datos.** Crear las tablas en Supabase con `pnpm --filter @workspace/db run push`
   una vez copiados los esquemas. Lo que se haya cargado en la base de Replit
   no vino en la descarga: hay que exportarlo aparte si se quiere conservar.
5. **Dependencias nuevas** (API): `@google/generative-ai`, `@turf/turf`.

## Origen del código

Se copió sin modificaciones, salvo la columna `nombre` del esquema `parcelas`.
Las referencias del frontend a `@workspace/api-client-react` corresponden al cliente de
`api-client/`, no al del visor.
