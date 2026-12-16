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
python3 detect.py chm_colon.tif detectados.geojson copas.tif   # cimas + copas
python3 fill.py chm_colon.tif detectados.geojson arbolado.geojson   # relleno de arboledas continuas
```
`detect.py`: suavizado gaussiano; cimas = máximos locales ≥ 3 m sobre una versión más suavizada (σ = 2)
con distancia mínima según altura; supresión de no-máximos (3 / 4 / 5,5 m); copas por watershed
limitadas a un radio alométrico (1,5 m + 0,35 × altura, entre 2,5 y 9 m); se descartan copas < 5 m².

`fill.py`: en el canopeo ≥ 3 m que quedó fuera de toda copa (hileras de vereda y patios que el CHM suaviza
como una sola mancha) ubica copas adicionales en los máximos de distancia al borde, separadas ≥ 3,5 m, con
radio = distancia al borde + 1 m, limitado al radio alométrico (hasta 7 m). Propiedad `o`: `c` = cima
detectada, `r` = copa estimada por relleno (en el visor, borde punteado).

## Resultado (16/12/2026)
- Con el relleno: 156.524 copas (92.515 cimas + 64.009 estimadas); canopeo ≥ 3 m cubierto por copas
  pasa de 24 % a 47 % en todo el recorte (lo no cubierto es sobre todo monte continuo en islas y zona rural).
  Las copas estimadas tienen posición aproximada: sirven para cobertura y conteo por manzana, no como
  inventario árbol por árbol.
- Solo cimas: 92.515 árboles en el recorte (casco, periurbano y quintas); altura mediana 9 m; diámetro de copa mediano 6 m.
- Control visual por muestreo sobre imagen satelital reciente: la mayoría de las detecciones cae sobre copas
  (≈ 8 de cada 10); se pierden árboles chicos, copas bajo otras copas y árboles posteriores a 2017–2019
  (estimado: se detecta ≈ 6 de cada 10 árboles visibles). Algunas detecciones caen junto a techos por el
  desfase entre imágenes de distinta fecha.
- `arbol.shp` (2009–2010) solo como referencia histórica: 52 % de sus copas tiene una detección 2017–2019.

## Próximos pasos
- Afinar con imagen RGB de alta resolución actual (ortofoto IGN/provincia o vuelo de dron) y DeepForest.
- Cargar las detecciones como borrador en el módulo de arbolado (`modulos/arbolado-urbano`) para validación.
