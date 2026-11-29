# Guía: llevar los DWG de redes municipales al catastro (EPSG:4326)

Archivos recibidos (27/11/2026) y diagnóstico a partir de la vista previa embebida en cada DWG:

| Archivo | Versión | Tipo de dibujo | Método de ajuste |
|---|---|---|---|
| AGUA – Acosta (29/11/21) | AC1032 (2018) | **Esquemático**: manzanas cuadradas numeradas, grilla ortogonal | TPS por intersecciones + snap a ejes |
| CLOACAS – Campodónico (01/06/22) | AC1032 | **Esquemático** (misma base que agua) | TPS + snap |
| CORDÓN actualizado (29/11/21) | AC1032 | Probablemente la misma base esquemática que agua (misma fecha); confirmar | TPS + snap |
| PAVIMENTO rígido y flexible (13/06/23) | AC1024 (2010) | Geometría real, grilla rotada, con parcelas | Helmert/afín con 4–6 puntos |
| CONEXIONES DOMICILIARIAS | AC1024 | Láminas por manzana (escala de lote) | Afín por manzana |
| PLANO COLÓN GAS | AC1032 | Ciudad completa en lámina, con norte rotado | Afín (verificar residuos) |
| EXTENSIÓN OBRA DE GAS 2022 | AC1032 (73 MB) | Ciudad completa en lámina | Afín |

> El `gas_red_dxf.geojson` actual se generó con `scripts/src/convert_dxf_networks.py`, que estima una transformación de similitud **automática** (centroide + eje principal + dispersión contra la mancha urbana). Es aproximada: reemplazarla por puntos de control.

## Paso 0 — Exportar a DXF
AutoCAD/BricsCAD: `GUARDARCOMO` → *DXF AutoCAD 2013*. Sin licencia: **ODA File Converter** (gratuito) DWG → DXF 2013. Trabajar siempre en **espacio modelo** (no en la lámina/layout).

## Paso 1 — Mirar las coordenadas (define todo)
Abrir el DXF y pasar el cursor sobre una esquina conocida:
- **X ≈ 5.4–5.6 millones / Y ≈ 6.43 millones** → Gauss-Krüger. Colón (≈ 58,13° O) cae en la **faja 6** (meridiano −57°): POSGAR 2007 faja 6 = `EPSG:5348`; POSGAR 94/98 faja 6 = `EPSG:22186`. Algunos catastros usan la faja 5 para toda la provincia (`EPSG:5347` / `22185`): probar ambas. Si coincide, **solo hay que asignar el CRS**, sin deformar.
- **Valores chicos (0–10.000)** → coordenadas locales de dibujo → ir al paso 2.

## Paso 2A — Planos con geometría real (pavimento, gas, conexiones)
Transformación de semejanza (Helmert, 4 parámetros) o afín (6 parámetros) con **4–6 puntos de control** bien repartidos: esquinas de manzana nítidas en los extremos del plano y uno en el centro.
```bash
# x_cad y_cad lon lat (tomados de Parcela.geojson / manzana.geojson)
ogr2ogr -f GeoJSON pavimento.geojson pavimento.dxf -a_srs EPSG:4326 -order 1 \
  -gcp 1234.5 876.0 -58.14321 -32.22110 \
  -gcp 3012.2 905.7 -58.12988 -32.22403 \
  -gcp 1302.9 2950.1 -58.14102 -32.20876 \
  -gcp 3100.4 3011.0 -58.12740 -32.21190
```
En QGIS: complemento **Vector Bender** (modo lineal/afín) o **Georreferenciador vectorial**. Aceptar el resultado si el error medio (RMS) es menor a ~1–2 m. Si queda mayor, el plano no es "real": tratarlo como esquemático.

## Paso 2B — Planos esquemáticos (agua, cloaca, cordón)
Una sola transformación no alcanza: el dibujo idealiza la grilla (manzanas cuadradas, calles rectas) y Colón no es así. Hay dos caminos:
1. **Rubber-sheeting (TPS)**: un punto de control por **intersección de calles** (decenas a cientos). Vector Bender en modo TPS, o `ogr2ogr ... -tps -gcp ...`. Luego, en QGIS, **Procesos → Ajustar geometrías a capa** (`snapgeometries`) contra los ejes de `Calle.geojson` / `vias.geojson`, con una tolerancia de 3–5 m.
2. **Redibujar sobre los ejes del catastro** (lo más coherente si es una cañería por cuadra): cortar los ejes de calle por cuadra y asignarles los atributos (diámetro, material, año) leyendo el plano esquemático. El número de manzana del esquema (`NMANZ`) sirve de llave. Para separar las redes por vereda: `Desplazar líneas` ±3 m.

Recomendación práctica: TPS + snap para tener todo rápido, y después corregir a mano los tramos que el snap no resuelva.

## Paso 3 — Cargar a Supabase/PostGIS
```bash
ogr2ogr -f PostgreSQL "PG:host=aws-0-<region>.pooler.supabase.com port=5432 dbname=postgres user=postgres.<ref> sslmode=require" \
  agua_red.geojson -nln red_agua -lco GEOMETRY_NAME=geom -t_srs EPSG:4326 -overwrite
```
Guardar el `source` (archivo, fecha del plano, autor) y el método de ajuste (`afin`/`tps`, RMS) como atributos de cada capa.
