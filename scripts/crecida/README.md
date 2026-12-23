# Crecida del río Uruguay en Colón

```bash
python3 crecida.py c_nivel.geojson Parcela.geojson manzana.geojson salida/
```
Genera `public/data/crecida.json` (% de cada parcela y manzana bajo agua por altura del hidrómetro, 5,0 a 11,0 m
cada 0,1 m) y `public/data/crecida_nivel.png` (primer nivel que inunda cada celda, EPSG:3857).

- **Terreno**: MDT de 5 m interpolado (TIN lineal) de las curvas de nivel municipales (equidistancia 1 m).
  Están en cota IGN: el punto MOP del puerto relevado por INA-CARU (6,93 m IGN) queda a 1 m de la curva de 7 m.
- **Cota del agua** = altura del hidrómetro de Colón − 0,26 m (cero de escala medido con GPS diferencial,
  INA-CARU 2019, "Campaña topográfica de ceros de escalas en el río Uruguay").
- **Modelo de bañera con conectividad**: se inunda el terreno por debajo de la cota del agua conectado con el
  cauce. No considera defensas, desagües, tiempo de la crecida ni pendiente de la superficie del agua; en fondos de
  arroyos (curvas más separadas) puede sobrestimar.
- Resultado: con 6,4 m (23/12/2026) 163 parcelas con agua; alerta 7,10 m: 194; evacuación 7,90 m: 278;
  récord 10,41 m: 1.162.

**Altura en vivo** (`src/lib/rioUruguay.ts`): tabla pública de la Prefectura Naval Argentina
(contenidosweb.prefecturanaval.gob.ar/alturas, estación 710) por el intermediario `/prefectura-alturas`
(netlify.toml y vite.config.ts). Registro sin validar; alerta 7,10 m y evacuación 7,90 m según Prefectura.
