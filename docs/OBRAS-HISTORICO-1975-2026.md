# Capa de obras privadas 1975–2026

Los archivos `artifacts/colon-3d/public/data/planos/obras-public.geojson` y `obras-professional.geojson` reúnen 5.819 trámites de obra visados entre 1975 y 2026. El visor arma los botones de año a partir del campo `ano`, así que no hace falta tocar código para sumar años.

## Origen de los datos

| `fuente_datos` | Qué es | Puntos |
|---|---|---|
| `Listado Excel (capa 2020-2025 existente)` | Capa anterior, sin cambios (incluye ubicaciones corregidas a mano) | 1.098 |
| `Listado Excel (LISTADO PLANOS-DIC-2024)` / `Listado Excel (2026.xlsm)` | Hojas por año de los listados de Obras Privadas | 3.796 |
| `Índice de PDF digitalizados` | Legajos escaneados en `F:\OP 2020\DIGITALIZACION` que no figuran en los listados (sobre todo 2015–2018). Solo traen año, legajo, expediente y ubicación | 925 |

Los registros 2020–2025 de los Excel cuyo expediente ya estaba en la capa anterior no se duplicaron.

## Ubicación

Cada trámite se ubica en el centroide de su parcela de `public/data/Parcela.geojson`:

1. Por partida municipal: `OBJETO` (`I008178`) = partida 8178 (`geolocation_source = partida_municipal`).
2. Si no coincide, por nomenclatura concesión (grupo) + manzana + parcela (`gru_manz_parc`), o manzana + parcela si es única (`manz_parc`).

`location_verification_status` vale `parcel_centroid_alta` o `parcel_centroid_media` (partida asignada a más de una parcela) en los puntos nuevos. Contra los 294 puntos ya verificados de 2020–2025, 283 quedaron a menos de 50 m (mediana 6 m).

Quedaron 648 trámites sin ubicar (partida inexistente en el catastro o sin nomenclatura); la lista se guarda fuera del repo.

## Datos personales

Igual que antes (ver README, Seguridad): ninguno de los dos archivos públicos trae propietario, profesionales, constructor ni observaciones. La versión con esos datos (`obras-admin.geojson`) se guarda fuera de GitHub y está en `.gitignore`.

## Campos nuevos

- `fuente_datos`: origen del registro.
- `m_existentes_antecedente_vivienda`, `m_existentes_antecedente_local`: m² con planos antecedentes.
- `terreno_m2` (solo `professional`).
- `existente_inaugurado`: en las hojas 2002–2008 la planilla registraba el estado ("Inaugurados", "Próx. a inaugurar") en lugar de relevamiento. "En construcción", "En ampliación" y "En proyecto" se volcaron a obra nueva, ampliación y proyectada.
