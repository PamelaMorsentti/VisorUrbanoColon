# Zonas tributarias y sectores de arbolado

## Zona 1 de actividades (`zona_actividades.py`)
Código Tributario Municipal, parte impositiva (dic. 2026), Art. 225. Zona 1 = parcelas con frente
(≤ 12 m del eje y ≥ 3 m de lado) a Urquiza y 12 de Abril entre Av. Quirós y Bv. González-Sanguinetti;
San Martín, Pte. Perón, A. Peyret, J. J. Paso y Av. Quirós en toda su extensión; Paysandú de Peyret a Perón;
y todas las parcelas entre Urquiza y San Martín en ese tramo. Zona 2 = el resto.
Falta el Camino Costero Norte y Sur: no está en la capa de calles.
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
