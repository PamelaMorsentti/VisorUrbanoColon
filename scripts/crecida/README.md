# Crecida del río Uruguay en Colón

```bash
python3 crecida.py c_nivel.geojson Parcela.geojson manzana.geojson salida/ 3357-1.img
```
`3357-1.img`: MDE-Ar v2.1 30 m del IGN, hoja 3357-1 (descarga oficial del IGN; no se versiona en el repo).
Genera `public/data/crecida.json` (% de cada parcela y manzana bajo agua por altura del hidrómetro, 5,0 a 11,0 m
cada 0,1 m) y `public/data/crecida_nivel.png` (primer nivel que inunda cada celda, EPSG:3857).

- **Terreno**: MDT de 5 m interpolado (TIN lineal) de las curvas de nivel municipales (equidistancia 1 m).
  Están en cota IGN: el punto MOP del puerto relevado por INA-CARU (6,93 m IGN) queda a 1 m de la curva de 7 m.
- **MDE-Ar v2.1 30 m (IGN)**: completa el terreno fuera de la cobertura de curvas (islas, bañados del sur) y marca
  el cauce (el IGN aplana el río en 4,0 m). En la zona común, diferencia mediana IGN − curvas = 0 m (p25 −1,05,
  p75 +1,36); en cotas < 8 m el IGN da ~1 m más alto por la vegetación ribereña (es un modelo de superficie).
- **Cota del agua** = altura del hidrómetro de Colón − 0,26 m (cero de escala medido con GPS diferencial,
  INA-CARU 2019, "Campaña topográfica de ceros de escalas en el río Uruguay").
- **Modelo de bañera con conectividad**: se inunda el terreno por debajo de la cota del agua conectado con el
  cauce. No considera defensas, desagües, tiempo de la crecida ni pendiente de la superficie del agua; en fondos de
  arroyos (curvas más separadas) puede sobrestimar.
- Resultado: con 6,4 m (23/12/2026) 163 parcelas con agua; alerta 7,10 m: 194; evacuación 7,90 m: 278;
  récord 10,41 m: 1.140.

**Altura en vivo** (`src/lib/rioUruguay.ts`): tabla pública de la Prefectura Naval Argentina
(contenidosweb.prefecturanaval.gob.ar/alturas, estación 710) por el intermediario `/prefectura-alturas`
(netlify.toml y vite.config.ts). Registro sin validar; alerta 7,10 m y evacuación 7,90 m según Prefectura.

## Contraste con la crecida de 2009
Informe de Prefectura Colón (2009): crecida desde el 22/11/2009 (7,90 m, etapa evacuación) hasta el 14/12/2009;
altura máxima **10,20 m a las 12:00 del 03/12/2009**. Máximas mensuales 2009: sep. 5,88 · oct. 4,69 · nov. 9,86 ·
dic. 10,20 (mín. dic. 3,36); ene. 2010: 5,75 m.

Capa `registro_crecida_2009.geojson`: 4 esquinas fotografiadas el 04/12/2009 por la Dirección de Obras Privadas
(carpeta "Marcación de Cota 10"; las fotos no se publican). Resultado con 10,2 m:
- Alem y Río Iguazú (terreno 9,77 m IGN): agua en la foto, agua en la simulación ✔
- Bernard y Vieytes (9,28 m): seco en la foto y en la simulación ✔
- Hernández y Evita (10,02 m) y Evita y Vieytes (8,99 m): agua en la esquina o a pocos metros; la simulación deja el
  agua a ~170–180 m y recién inunda con 10,3 m ✘. El bajo está detrás de un umbral de ~10,0 m IGN; en 2009 se llenó en
  parte (Bernard y Vieytes, a 9,28 m, quedó seco), probablemente por los desagües pluviales.
- Las fotos IMG_4247–4411 tienen fecha de cámara 30/12/2009 pero muestran calles navegables, incompatible con la
  máxima de diciembre después del pico: la fecha de esa cámara probablemente esté mal.

### Fotos del 27/11/2009 (marcación de cota 10)
Río ≈ 9,86 m (máxima de noviembre) → agua ≈ 9,60 m IGN. Las marcas naranjas de cota 10 en postes, medianera y
columna quedan ~0,3–0,4 m sobre el agua: la marcación municipal concuerda con el IGN y con el cero de escala usado.
Terreno estimado = 9,60 − profundidad observada (±0,3 m):

| Punto | Curvas | Foto | Error de las curvas |
|---|---|---|---|
| Paysandú y Belgrano | 7,01 | ≈ 8,70 | −1,7 m |
| Belgrano 432 | 8,00 | ≈ 9,10 | −1,1 m |
| Edificio sobre A. Peyret | 5,68 | ≈ 9,20 | −3,5 m |
| A. Peyret y Bvard. Gaillard | 5,32 | ≈ 8,95 | −3,6 m |
| 3 de Febrero 395 y Rocamora | 8,81 | ≈ 9,10 | −0,3 m |
| Bvard. Gaillard y 3 de Febrero | 8,26 | ≈ 8,85 | −0,6 m |

En la franja de la costanera norte las curvas de nivel están desactualizadas (rellenos posteriores al relevamiento
o curvas del antiguo barranco) y la simulación exagera la inundación. Hacia el interior (3 de Febrero) coinciden.
