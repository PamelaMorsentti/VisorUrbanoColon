# Impermeabilización estimada del suelo

```bash
python3 imperm.py ndvi_2026.tif Edif.geojson Parcela.geojson manzana.geojson impermeabilizacion.json
```
`ndvi_2026.tif`: mediana NDVI Sentinel-2 del verano 2025–26 (ver `scripts/arbolado/verde_sentinel2.py`).

Método (grilla de 2 m en UTM 21S):
1. **Techos**: polígonos de `Edif.geojson` (todas las plantas, unidos), 100 % impermeables. Códigos TIPO del catastro
   municipal: CC cubierto chapa, SC semicubierto chapa, CL cubierto losa, SL semicubierto losa, CT cubierto teja,
   ST semicubierto teja, GC galpón cubierto, EC en construcción, SI sin identificación → techo. PI pileta → clase
   propia (sellada, no absorbente). PA patio abierto y D demolido → no son techo (los estima Sentinel-2 como el resto
   del lote).
   NJ no justipreciable (51 polígonos) → techo. Códigos sin definir (GL, GS, GT, NI, TE, TR, PL, T, vacío;
   ~130 polígonos) → techo, a confirmar.
2. **Verde**: fracción de vegetación de cada píxel de 10 m por desmezcla lineal del NDVI entre el NDVI mediano de
   techos puros (0,09) y el percentil 95 de vegetación (0,88). La vegetación se ubica solo en la parte libre de techo.
3. **Sin vegetación fuera de techo**: el resto (solados, cocheras, veredas internas, tierra compactada o suelo desnudo).
4. Sellado estimado = techos + piletas + sin vegetación. C = 0,90·(techo + pileta) + 0,80·sin vegetación + 0,20·verde.
5. **Suelo absorbente** (Explorar Parcelas → Suelo absorbente y ficha de parcela): exigido por zona según la tabla de la
   Ord. 130/22 y 02/25 (`src/lib/zonaData.ts`, ponderado por frentes en esquinas y pasantes) contra el verde estimado.
   Cumple: verde ≥ exigido. Dudoso: el verde no alcanza pero lo libre de techos y piletas sí. No cumple: techos y
   piletas solos dejan menos que lo exigido. Resultado: 10.688 cumplen, 1.080 dudosas, 303 no cumplen.

Limitaciones: no incluye calles (no hay capa de tipo de calzada); una copa sobre un solado cuenta como verde; en
lotes chicos cada píxel mezcla parcelas vecinas. 

Resultado (16/12/2026): casco urbano (739 manzanas ≤ 2 ha) 54 % sellado (24 % techos, 30 % sin vegetación,
46 % verde), C ponderado 0,55.
