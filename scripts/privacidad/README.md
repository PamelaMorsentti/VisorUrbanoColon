# Privacidad: nombres de personas en los datos

`limpiar_nombres.py` quita nombres de titulares, adjudicatarios y propietarios de los archivos versionados
(el repositorio y el sitio publicado son públicos). Se conserva solo el titular institucional (Municipalidad,
Estado, IAPV, organismos, empresas y entidades, "P.H.", "CALLE PUBLICA"); la parte que nombra a una persona
se descarta siempre. Correr después de incorporar datos nuevos del catastro o del registro de obras:

```bash
python3 scripts/privacidad/limpiar_nombres.py
```

Archivos que trata: `Parcela`, `SuperP` y `parcela_inundacion_cota10` (GeoJSON, campo NOMBRE); shapefiles de
origen en `attached_assets` (DBF, campo NOMBRE, editado en el lugar sin tocar la geometría); obras públicas y
profesionales (identificador del PDF del legajo, sin el nombre del propietario); `diagnostico_parcelas_iapv_oct2025.csv`;
columna "Propietario" del listado de planos en `_temporal`.

Los nombres siguen en el historial de git y en despliegues anteriores de Netlify; borrarlos de ahí requiere
reescribir el historial (decisión del administrador del repositorio).
