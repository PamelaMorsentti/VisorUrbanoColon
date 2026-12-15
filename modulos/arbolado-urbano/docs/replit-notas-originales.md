# Arbolado Urbano - Municipio de Colón, Entre Ríos

Sistema de inventario digital de arbolado urbano para uso municipal interno. Permite registrar, visualizar y gestionar árboles en el ejido urbano de Colón, con mapa interactivo, filtros, exportación GeoJSON para QGIS y módulo de carga manual.

## Run & Operate

- `pnpm --filter @workspace/arbolado-urbano run dev` — app web (frontend)
- `pnpm --filter @workspace/api-server run dev` — API server (puerto 8080)
- `pnpm run typecheck` — typecheck completo
- `pnpm run build` — build de todos los paquetes
- `pnpm --filter @workspace/api-spec run codegen` — regenerar hooks y schemas desde OpenAPI
- `pnpm --filter @workspace/db run push` — aplicar cambios de esquema a la DB

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + Leaflet (react-leaflet)
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (desde spec OpenAPI)
- Mapa: OpenStreetMap tiles, centrado en Colón (-32.2235, -58.1448)

## Where things live

- `lib/api-spec/openapi.yaml` — contrato OpenAPI (fuente de verdad)
- `lib/db/src/schema/arbolado.ts` — tabla `arbolado` (inventario de árboles)
- `lib/db/src/schema/imagenes.ts` — tabla `imagenes` (fotos asociadas a árboles)
- `artifacts/api-server/src/routes/arboles.ts` — endpoints CRUD + stats + GeoJSON
- `artifacts/api-server/src/routes/especies.ts` — endpoint de especies
- `artifacts/arbolado-urbano/src/pages/` — páginas del frontend
- `artifacts/arbolado-urbano/src/lib/map-utils.ts` — utilidades del mapa Leaflet

## Architecture decisions

- Coordenadas almacenadas como `numeric(12,8)` en WGS84 (EPSG:4326). Preparado para agregar columna PostGIS geometry en futuro cuando se integren los SHP catastrales.
- CRS del catastro municipal pendiente de confirmar — se asume WGS84 para el MVP.
- Los SHP de parcelas y calles del municipio se integrarán via importación GeoJSON/SHP en el backend (módulo pendiente).
- Autenticación/autorización NO implementada en el MVP — los endpoints de escritura son públicos. Se debe agregar auth antes de exponer en red pública.
- `fecha_relevamiento` siempre serializada a `YYYY-MM-DD` string para evitar drift de formato entre zonas horarias.

## Product

- **Dashboard** (`/`): estadísticas del inventario (total, por estado, por especie, por fuente)
- **Mapa Interactivo** (`/mapa`): mapa Leaflet con marcadores coloreados por estado sanitario, panel de filtros, popup de detalle
- **Inventario** (`/inventario`): tabla paginada con búsqueda y filtros
- **Registrar Árbol** (`/arboles/nuevo`): formulario con selector de coordenadas en mapa
- **Detalle/Edición** (`/arboles/:id`): edición en línea de todos los campos
- **Export GeoJSON** (`GET /api/arboles/geojson`): exporta directamente a QGIS

## User preferences

- App en español argentino (labels, fechas dd/MM/yyyy)
- Sin emojis en la UI
- Sistema de coordenadas: WGS84 por defecto (confirmar con el municipio)
- Datos catastrales (SHP de parcelas y calles): disponibles, pendientes de compartir

## Gotchas

- Vite requiere importar `leaflet/dist/leaflet.css` para que el mapa muestre correctamente
- Los tipos de `@workspace/api-client-react` se importan desde el root del paquete, NO desde subpaths como `/api.schemas`
- Al cambiar el esquema Drizzle, correr `pnpm --filter @workspace/db run push` y luego `pnpm run typecheck:libs`

## Pointers

- Ver skill `pnpm-workspace` para estructura del workspace, TypeScript y paquetes
- Ver `lib/api-spec/openapi.yaml` para el contrato completo de la API
