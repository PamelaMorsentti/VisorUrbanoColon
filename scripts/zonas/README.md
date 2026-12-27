# Zonas tributarias y sectores de arbolado

## Zona 1 de actividades (`zona_actividades.py`)
Código Tributario Municipal, parte impositiva (dic. 2026), Art. 225. Zona 1 = parcelas con frente
(≤ 12 m del eje y ≥ 3 m de lado) a Urquiza y 12 de Abril entre Av. Quirós y Bv. González-Sanguinetti;
San Martín, Pte. Perón, A. Peyret, J. J. Paso y Av. Quirós en toda su extensión; Paysandú de Peyret a Perón;
y todas las parcelas entre Urquiza y San Martín en ese tramo. Zona 2 = el resto.
Camino Costero Norte (continuación de Peyret pasando Batalla de Cepeda) y Sur (de Ansaldi y Bernard al arroyo de la Leche): traza aproximada, no están en la capa de calles.
```
python3 zona_actividades.py ../../artifacts/colon-3d/public/data salida.geojson
```

## Sectores de arbolado (Ord. 54/2017)
Desde el plano escaneado `plano_sectores_arbolado.png` y la tabla de especies por sector (`especies.py`).
1. `gcp.py`: 600 cruces de calles (rótulo del plano ↔ capa Calle) → homografía plano→UTM 21S
   (error mediano 7,6 m).
2. `regiones2.py`: líneas azules del plano como límites; cada sector se rellena desde su rótulo
   (donde una línea no cierra, gana el rótulo más cercano por dentro).
3. `manzanas_sector.py`: cada manzana toma el sector donde cae. `exportar_arbolado.py` arma
   `public/data/zonas_arbolado.geojson`.
Límite aproximado: 6eA (el plano no marca su borde con aA) y la franja Sanguinetti–Ramírez al este de Paysandú (sin rótulo).

## Categorías de la Tasa General Inmobiliaria (`tgi/`)
Arts. 218–219. Fuentes: `PAVIMENTO RIGIDO Y FLEXIBLE 13-6-2023.dxf` (tipo según la leyenda del plano: capa + color + trama;
las calles de ripio no cuentan como pavimento) y `CORDON ACTUALIZADO (29.11.21).dwg` (capas de cordón por obra y año, sin las de proyecto).
Los DWG/DXF son planos esquemáticos: `gcp_cad.py` ubica el plano de pavimento con 590 cruces de calles
(error mediano 7,5 m); el de cordón está desplazado (+7983, +4408) respecto del de pavimento.
`categorias.py`: cuadra pavimentada si ≥ 50 % de su eje cae en pavimento; con cordón si ≥ 50 % tiene cordón a ≤ 14 m.
Parcela A si tiene frente a una cuadra pavimentada, B si tiene frente con cordón, C núcleo urbano o periurbano con calle abierta,
D el resto (zonas de la Ord. 130/22). Es una estimación: no reemplaza la categoría registrada en Catastro.

`capas_infra.py` arma las capas `pavimento.geojson` y `cordon_cuneta.geojson` por cuadra; `exportar_tgi.py` arma `categorias_tgi.geojson`.
