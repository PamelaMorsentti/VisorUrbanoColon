# Impermeabilización estimada del suelo

```bash
python3 imperm.py ndvi_2026.tif Edif.geojson Parcela.geojson manzana.geojson impermeabilizacion.json
```
`ndvi_2026.tif`: mediana NDVI Sentinel-2 del verano 2025–26 (ver `scripts/arbolado/verde_sentinel2.py`).

Método (grilla de 2 m en UTM 21S):
1. **Techos**: todos los polígonos de `Edif.geojson` (todas las plantas, unidos). Se toman como 100 % impermeables,
   sin distinguir por TIPO (pendiente: significado de los códigos CC, SC, CL, SL, CT, GC, ST, PI, EC, PA, SI).
2. **Verde**: fracción de vegetación de cada píxel de 10 m por desmezcla lineal del NDVI entre el NDVI mediano de
   techos puros (0,09) y el percentil 95 de vegetación (0,88). La vegetación se ubica solo en la parte libre de techo.
3. **Sin vegetación fuera de techo**: el resto (solados, cocheras, veredas internas, tierra compactada o suelo desnudo).
4. Sellado estimado = techos + sin vegetación. C = 0,90·techo + 0,80·sin vegetación + 0,20·verde.

Limitaciones: no incluye calles (no hay capa de tipo de calzada); una copa sobre un solado cuenta como verde; en
lotes chicos cada píxel mezcla parcelas vecinas. Pendiente: comparar con el coeficiente de absorción por zona de la
Ord. 130 (valores por zona no disponibles en el texto ordenado).

Resultado (16/12/2026): casco urbano (739 manzanas ≤ 2 ha) 54 % sellado (24 % techos, 30 % sin vegetación,
46 % verde), C ponderado 0,55.
