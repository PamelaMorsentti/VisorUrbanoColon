# Revisión de los proyectos de Replit (15/12/2026)

Se descargaron como .zip los 7 proyectos de la cuenta de Replit `@PamelaMorsentti` y se
compararon con este repo. La regla fue **incorporar solo lo que sea más nuevo o no esté
en el repo, sin cambiar lo existente**.

| Proyecto Replit | Último cambio | Resultado |
|---|---|---|
| Colon-Entre-Rios ("Colón 3D — Visor Urbano") | 18/04/2026 | **Ya está en el repo.** Sus 12 commits forman el inicio de la historia de este repo, que después siguió hasta dic. 2026. Las diferencias de archivos se deben a que el repo es más nuevo (por ejemplo, la limpieza de datos personales del 29/11/2026). No se trae nada, para no reintroducir titulares en `Parcela.geojson` ni en `SuperP.geojson`. |
| Colon-Catastro ("Arbolado Urbano") | 07/07/2026 | **Se incorpora como módulo nuevo** en `modulos/arbolado-urbano/` (ver su README). Sus SHP de Parcela son idénticos a `attached_assets/SHP Octubre2025` y el de calles es más viejo, así que no se traen. |
| Calculo-Estructural-Argentino | 12/02/2026 | Fuera del alcance del visor (cálculo CIRSOC 201). |
| Norma-Verify | 02/01/2026 | Verificación normativa de proyectos con IA. Podría servir más adelante para trámites de Obras Privadas, pero tiene otro stack; no se incorpora. |
| Piano-Tutor, REALDRIVE, TempoLife | 2026 | No relacionados con el visor. |

Las bases de datos PostgreSQL de Replit no vienen en los .zip. Si hay registros
cargados allí (por ejemplo, árboles), hay que exportarlos aparte.

## Pendiente detectado (no se modificó)

`attached_assets/SHP Octubre2025/Parcela.dbf` y `SuperP.dbf` todavía tienen el campo
`NOMBRE` con titulares, y el repo es público. Conviene evaluar si se sacan del repo, como
se hizo con los GeoJSON el 29/11/2026.
