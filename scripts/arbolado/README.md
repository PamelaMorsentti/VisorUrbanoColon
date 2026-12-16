# Detección de arbolado (alturas de copa Meta/WRI v2)

Genera `artifacts/colon-3d/public/data/arbolado_detectado.geojson` (capa "Arbolado detectado (IA)").

## Datos de entrada
- *High Resolution Canopy Height Maps v2* de Meta y WRI (DINOv3, 1 m, licencia abierta, uso comercial permitido).
  Bucket público `s3://dataforgood-fb-data/forests/v2/global/dinov3_global_chm_v2_ml3/chm/`.
  Colón queda en los cuadrantes (quadkey z10) `2103211010` (ciudad) y `2103211012` (sur del ejido), ~100 MB c/u.
- Fechas de las imágenes satelitales base para Colón (metadata del mismo bucket): **2017–2019**.
  El mapa no refleja árboles plantados o talados después.

## Pasos
```bash
python3 crop.py <carpeta con los .tif> chm_colon.tif          # recorte al casco + periurbano
python3 detect.py chm_colon.tif arbolado.geojson copas.tif     # cimas + copas
```
`detect.py`: suavizado gaussiano; cimas = máximos locales ≥ 3 m sobre una versión más suavizada (σ = 2)
con distancia mínima según altura; supresión de no-máximos (3 / 4 / 5,5 m); copas por watershed
limitadas a un radio alométrico (1,5 m + 0,35 × altura, entre 2,5 y 9 m); se descartan copas < 5 m².

## Resultado (16/12/2026)
- 92.515 árboles en el recorte (casco, periurbano y quintas); altura mediana 9 m; diámetro de copa mediano 6 m.
- Control visual por muestreo sobre imagen satelital reciente: la mayoría de las detecciones cae sobre copas
  (≈ 8 de cada 10); se pierden árboles chicos, copas bajo otras copas y árboles posteriores a 2017–2019
  (estimado: se detecta ≈ 6 de cada 10 árboles visibles). Algunas detecciones caen junto a techos por el
  desfase entre imágenes de distinta fecha.
- `arbol.shp` (2009–2010) solo como referencia histórica: 52 % de sus copas tiene una detección 2017–2019.

## Próximos pasos
- Afinar con imagen RGB de alta resolución actual (ortofoto IGN/provincia o vuelo de dron) y DeepForest.
- Cargar las detecciones como borrador en el módulo de arbolado (`modulos/arbolado-urbano`) para validación.
