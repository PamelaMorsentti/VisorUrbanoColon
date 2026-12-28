// Actualización de la capa de parcelas desde un SHP o GeoJSON del catastro municipal.
// Compara la capa nueva con la publicada, parcela por parcela, usando la nomenclatura
// (NCP) como clave, y arma la capa actualizada y un informe de cambios.
import shp, { parseShp, parseDbf, combine } from "shpjs";
import proj4 from "proj4";
import { area, bbox, centroid, distance, featureCollection, intersect, rewind } from "@turf/turf";
import { supabase } from "@/lib/supabase";

export type Feature = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, Record<string, unknown>>;
export type FC = { type: "FeatureCollection"; features: Feature[] };

export type TipoCambio = "nueva" | "baja" | "geometria" | "datos" | "igual";

export interface Cambio {
  clave: string;
  tipo: TipoCambio;
  detalle: string;
  areaAntes?: number;
  areaDespues?: number;
  campos?: string[];
  antes?: Feature;
  despues?: Feature;
}

export interface Comparacion {
  cambios: Cambio[];
  conteo: Record<TipoCambio, number>;
  camposSoloNuevos: string[];
  camposSoloActuales: string[];
  camposSensibles: string[];
  sinClave: number;
  clavesRepetidas: string[];
  proyeccion: string;
}

// Campos con datos de personas: nunca van a la capa publicada (es pública).
const SENSIBLE = /(NOMBRE|TITULAR|PROPIET|APELLIDO|DNI|CUIT|CUIL|DOCUM|DOMICIL|DIRECCION_POSTAL|TELEF|MAIL|CORREO)/i;
// Campos que calcula el visor y se conservan de la capa actual.
const DERIVADOS = new Set(["titularidad_clase"]);

const GK5 = "+proj=tmerc +lat_0=-90 +lon_0=-60 +k=1 +x_0=5500000 +y_0=0 +ellps=WGS84 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs";
const GK6 = "+proj=tmerc +lat_0=-90 +lon_0=-57 +k=1 +x_0=6500000 +y_0=0 +ellps=WGS84 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs";
const UTM21S = "+proj=utm +zone=21 +south +datum=WGS84 +units=m +no_defs";

function primeraCoord(fc: FC): [number, number] | null {
  for (const f of fc.features) {
    const g = f.geometry;
    if (!g) continue;
    const c = g.type === "Polygon" ? g.coordinates[0]?.[0] : g.coordinates[0]?.[0]?.[0];
    if (c) return [c[0], c[1]];
  }
  return null;
}

/** Si el archivo vino sin .prj, deduce la proyección por el rango de coordenadas y la pasa a lon/lat. */
function aLonLat(fc: FC): string {
  const c = primeraCoord(fc);
  if (!c) return "sin geometría";
  const [x, y] = c;
  let def: string | null = null; let nombre = "WGS84 (lon/lat)";
  if (Math.abs(x) <= 180 && Math.abs(y) <= 90) return nombre;
  if (x > 5_000_000 && x < 6_000_000) { def = GK5; nombre = "Gauss-Krüger faja 5 (POSGAR)"; }
  else if (x > 6_000_000 && x < 7_000_000) { def = GK6; nombre = "Gauss-Krüger faja 6 (POSGAR)"; }
  else if (x > 100_000 && x < 900_000 && y > 6_000_000) { def = UTM21S; nombre = "UTM 21 Sur"; }
  if (!def) throw new Error(`No se reconoce la proyección del archivo (primera coordenada ${x}, ${y}). Agregá el archivo .prj.`);
  const t = proj4(def, "WGS84");
  const conv = (r: number[][]) => r.map(p => t.forward([p[0], p[1]]));
  for (const f of fc.features) {
    const g = f.geometry;
    if (g.type === "Polygon") g.coordinates = g.coordinates.map(conv);
    else g.coordinates = g.coordinates.map(pl => pl.map(conv));
  }
  return nombre + " → WGS84";
}

/** Lee un .zip (shp+dbf+prj), varios archivos sueltos (.shp, .dbf, .prj, .cpg) o un GeoJSON. */
export async function leerCapa(archivos: File[]): Promise<{ fc: FC; proyeccion: string }> {
  const porExt = new Map(archivos.map(f => [f.name.split(".").pop()!.toLowerCase(), f]));
  let fc: FC;
  let declarada = false;
  if (porExt.has("geojson") || porExt.has("json")) {
    fc = JSON.parse(await (porExt.get("geojson") ?? porExt.get("json"))!.text());
    declarada = true;
  } else if (porExt.has("zip")) {
    const r = await shp(await porExt.get("zip")!.arrayBuffer());
    fc = (Array.isArray(r) ? r[0] : r) as unknown as FC;
  } else if (porExt.has("shp")) {
    const shpBuf = await porExt.get("shp")!.arrayBuffer();
    const prj = porExt.has("prj") ? await porExt.get("prj")!.text() : undefined;
    const dbf = porExt.has("dbf") ? await porExt.get("dbf")!.arrayBuffer() : undefined;
    const cpg = porExt.has("cpg") ? await porExt.get("cpg")!.text() : undefined;
    const geoms = parseShp(shpBuf, prj);
    const props = dbf ? parseDbf(dbf, (cpg ?? "latin1") as unknown as ArrayBuffer) : geoms.map(() => ({}));
    fc = combine([geoms, props]) as unknown as FC;
    declarada = Boolean(prj);
  } else {
    throw new Error("Elegí un .zip con el SHP, los archivos .shp y .dbf (y .prj si lo tenés), o un .geojson.");
  }
  fc.features = (fc.features || []).filter(f => f.geometry && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon"));
  if (!fc.features.length) throw new Error("El archivo no tiene polígonos.");
  const proyeccion = declarada ? "según su .prj → WGS84" : aLonLat(fc);
  // Orden de vértices estándar (anillo exterior antihorario): algunos SHP lo traen al revés
  // y la superficie se calcularía mal.
  fc.features = fc.features.map(f => rewind(f, { mutate: true }) as Feature);
  return { fc, proyeccion };
}

export function camposDe(fc: FC): string[] {
  const s = new Set<string>();
  for (const f of fc.features.slice(0, 500)) Object.keys(f.properties || {}).forEach(k => s.add(k));
  return [...s];
}

export function normalizarClave(v: unknown): string {
  return String(v ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

function areaM2(f: Feature): number { try { return area(f); } catch { return 0; } }
function iguales(a: unknown, b: unknown): boolean {
  if (a == null || a === "") return b == null || b === "";
  if (typeof a === "number" || typeof b === "number") {
    const x = Number(a), y = Number(b);
    if (Number.isFinite(x) && Number.isFinite(y)) return Math.abs(x - y) <= Math.max(0.5, Math.abs(x) * 1e-6);
  }
  return String(a).trim() === String(b ?? "").trim();
}

export function comparar(actual: FC, nueva: FC, claveActual: string, claveNueva: string, parcial: boolean, proyeccion: string): Comparacion {
  const idxA = new Map<string, Feature>();
  for (const f of actual.features) { const k = normalizarClave(f.properties?.[claveActual]); if (k) idxA.set(k, f); }
  const idxN = new Map<string, Feature>(); const repetidas = new Set<string>(); let sinClave = 0;
  for (const f of nueva.features) {
    const k = normalizarClave(f.properties?.[claveNueva]);
    if (!k) { sinClave++; continue; }
    if (idxN.has(k)) repetidas.add(k);
    idxN.set(k, f);
  }
  const camposA = new Set(camposDe(actual)); const camposN = camposDe(nueva);
  const sensibles = camposN.filter(c => SENSIBLE.test(c) && !DERIVADOS.has(c));
  const comunes = camposN.filter(c => camposA.has(c) && !SENSIBLE.test(c) && !DERIVADOS.has(c) && c !== claveNueva && c.toUpperCase() !== "AREA");
  const cambios: Cambio[] = [];
  for (const [k, n] of idxN) {
    const a = idxA.get(k);
    if (!a) { cambios.push({ clave: k, tipo: "nueva", detalle: `Nueva parcela (${Math.round(areaM2(n)).toLocaleString("es-AR")} m²)`, despues: n, areaDespues: areaM2(n) }); continue; }
    const aa = areaM2(a), an = areaM2(n);
    let mov = 0;
    try { mov = distance(centroid(a), centroid(n), { units: "meters" }); } catch { /* sin dato */ }
    const difA = aa ? Math.abs(an - aa) / aa : 0;
    const campos = comunes.filter(c => !iguales(a.properties?.[c], n.properties?.[c]));
    if (difA > 0.01 || mov > 1.5) {
      cambios.push({ clave: k, tipo: "geometria", antes: a, despues: n, areaAntes: aa, areaDespues: an, campos,
        detalle: `Superficie ${Math.round(aa).toLocaleString("es-AR")} → ${Math.round(an).toLocaleString("es-AR")} m² (${difA >= 0.0005 ? (an >= aa ? "+" : "−") + (difA * 100).toFixed(1) + " %" : "igual"}) · se movió ${mov.toFixed(1)} m${campos.length ? ` · datos: ${campos.join(", ")}` : ""}` });
    } else if (campos.length) {
      cambios.push({ clave: k, tipo: "datos", antes: a, despues: n, campos,
        detalle: campos.map(c => `${c}: ${a.properties?.[c] ?? "—"} → ${n.properties?.[c] ?? "—"}`).join(" · ") });
    } else cambios.push({ clave: k, tipo: "igual", detalle: "", antes: a, despues: n });
  }
  if (!parcial) {
    for (const [k, a] of idxA) if (!idxN.has(k)) cambios.push({ clave: k, tipo: "baja", detalle: `No está en la capa nueva (${Math.round(areaM2(a)).toLocaleString("es-AR")} m²)`, antes: a, areaAntes: areaM2(a) });
  } else {
    // En una actualización parcial, una parcela vieja que quedó cubierta por parcelas nuevas
    // con otra nomenclatura (subdivisión o unificación) se da de baja.
    const nuevas = cambios.filter(c => c.tipo === "nueva");
    if (nuevas.length) {
      const cajas = nuevas.map(c => ({ c, b: bbox(c.despues!) }));
      const solapa = (x: number[], y: number[]) => x[0] <= y[2] && x[2] >= y[0] && x[1] <= y[3] && x[3] >= y[1];
      for (const [k, a] of idxA) {
        if (idxN.has(k)) continue;
        const ba = bbox(a); const aa = areaM2(a); if (!aa) continue;
        let cubierta = 0; const por: string[] = [];
        for (const { c, b } of cajas) {
          if (!solapa(ba, b)) continue;
          try {
            const i = intersect(featureCollection([a, c.despues!]) as never);
            const ai = i ? area(i) : 0;
            if (ai > 0.05 * aa) { cubierta += ai; por.push(c.clave); }
          } catch { /* geometría inválida */ }
        }
        if (cubierta > 0.5 * aa) cambios.push({ clave: k, tipo: "baja", antes: a, areaAntes: aa,
          detalle: `Reemplazada por ${por.join(", ")} (subdivisión o unificación)` });
      }
    }
  }
  const conteo = { nueva: 0, baja: 0, geometria: 0, datos: 0, igual: 0 } as Record<TipoCambio, number>;
  cambios.forEach(c => conteo[c.tipo]++);
  return {
    cambios, conteo, sinClave, clavesRepetidas: [...repetidas], proyeccion,
    camposSoloNuevos: camposN.filter(c => !camposA.has(c) && !SENSIBLE.test(c)),
    camposSoloActuales: [...camposA].filter(c => !camposN.includes(c)),
    camposSensibles: sensibles,
  };
}

/** Capa actualizada: parcelas nuevas y modificadas desde el archivo nuevo, sin campos de personas.
 *  En modo parcial se conservan las parcelas que el archivo no trae. */
export function capaActualizada(actual: FC, comp: Comparacion, claveActual: string, claveNueva: string, parcial: boolean): FC {
  const porClave = new Map(comp.cambios.map(c => [c.clave, c]));
  const salida: Feature[] = [];
  const limpiar = (p: Record<string, unknown>) => Object.fromEntries(Object.entries(p).filter(([k]) => DERIVADOS.has(k) || !SENSIBLE.test(k)));
  const redondear = (g: Feature["geometry"]): Feature["geometry"] => {
    const r = (p: number[]) => [Math.round(p[0] * 1e7) / 1e7, Math.round(p[1] * 1e7) / 1e7];
    return g.type === "Polygon" ? { type: "Polygon", coordinates: g.coordinates.map(a => a.map(r)) }
      : { type: "MultiPolygon", coordinates: g.coordinates.map(pl => pl.map(a => a.map(r))) };
  };
  for (const f of actual.features) {
    const k = normalizarClave(f.properties?.[claveActual]);
    const c = porClave.get(k);
    if (!c) { if (parcial || !k) salida.push({ ...f, properties: limpiar(f.properties || {}) }); continue; }
    if (c.tipo === "baja") continue;
    const n = c.despues!;
    const props: Record<string, unknown> = limpiar({ ...f.properties, ...(n.properties || {}) });
    if (claveNueva !== claveActual) { props[claveActual] = n.properties?.[claveNueva]; }
    if ("AREA" in props) props.AREA = Math.round(areaM2(n) * 100) / 100;
    for (const d of DERIVADOS) if (f.properties && d in f.properties) props[d] = f.properties[d];
    salida.push({ type: "Feature", geometry: redondear(n.geometry), properties: props });
  }
  for (const c of comp.cambios) if (c.tipo === "nueva") {
    const props: Record<string, unknown> = limpiar(c.despues!.properties || {});
    if (claveNueva !== claveActual) props[claveActual] = c.despues!.properties?.[claveNueva];
    props.AREA = Math.round(areaM2(c.despues!) * 100) / 100;
    props.titularidad_clase = "Sin dato";
    salida.push({ type: "Feature", geometry: redondear(c.despues!.geometry), properties: props });
  }
  return { type: "FeatureCollection", features: salida };
}

export function informeCSV(comp: Comparacion, vinculos: Map<string, { titulares: number; obras: number }>): string {
  const esc = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const NOMBRES: Record<TipoCambio, string> = { nueva: "Nueva", baja: "Baja", geometria: "Cambió la forma", datos: "Cambiaron datos", igual: "Sin cambios" };
  const filas = ["nomenclatura;cambio;detalle;titulares_vinculados;obras_vinculadas"];
  for (const c of comp.cambios) if (c.tipo !== "igual") {
    const v = vinculos.get(c.clave);
    filas.push([esc(c.clave), esc(NOMBRES[c.tipo]), esc(c.detalle), v?.titulares ?? "", v?.obras ?? ""].join(";"));
  }
  return "\ufeff" + filas.join("\n");
}

/** Titulares y obras guardados para cada nomenclatura (solo administrador; devuelve conteos). */
export async function vinculos(ncps: string[]): Promise<Map<string, { titulares: number; obras: number }> | null> {
  const out = new Map<string, { titulares: number; obras: number }>();
  for (let i = 0; i < ncps.length; i += 500) {
    const { data, error } = await supabase.rpc("parcelas_vinculos", { p_ncps: ncps.slice(i, i + 500) });
    if (error) return null;
    for (const r of (data as { ncp: string; titulares: number; obras: number }[]) ?? []) out.set(normalizarClave(r.ncp), { titulares: r.titulares, obras: r.obras });
  }
  return out;
}
