// Indicadores derivados por parcela y por arbol, calculados en el navegador
// con los datos que ya publica el visor (Parcela, zonas, inundacion, arbol).
// Inspirado en la ficha de parcela y el menu "Explorar" de Ciudad 3D (CABA),
// en el build-out de CommunityViz y en los visores de arbolado UFEI / Wellington.

// El proyecto no tiene @types/geojson; se usan alias laxos como en MapViewer.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FeatureCollection = { features: Array<{ geometry: any; properties?: Record<string, any> | null }> };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Geometry = any;
import { ZONA_NORMAS, type ZonaNormas } from "@/lib/zonaData";

// ─── Normativa por zona ────────────────────────────────────────────────────────

function parseCoef(value: string | undefined): number | null {
  if (!value) return null;
  const m = value.replace(/\./g, "").replace(",", ".").match(/\d+(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) ? n : null;
}

export interface ZonaResumen {
  zona: string;
  categorias: ZonaNormas[];
  fotMax: number | null;
  fotMin: number | null;
  fosMax: number | null;
}

export function getZonaResumen(zona: string | null): ZonaResumen | null {
  if (!zona) return null;
  const categorias = ZONA_NORMAS[zona] || [];
  const fots = categorias.map(c => parseCoef(c.fot)).filter((n): n is number => n != null);
  const foss = categorias.map(c => parseCoef(c.fos)).filter((n): n is number => n != null);
  return {
    zona,
    categorias,
    fotMax: fots.length ? Math.max(...fots) : null,
    fotMin: fots.length ? Math.min(...fots) : null,
    fosMax: foss.length ? Math.max(...foss) : null,
  };
}

// ─── Enlace directo a la parcela ───────────────────────────────────────────────

export const PARCEL_URL_PARAM = "ncp";

export function buildParcelLink(ncp: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set(PARCEL_URL_PARAM, ncp);
  return url.toString();
}

export function readParcelParam(): string | null {
  try {
    const v = new URLSearchParams(window.location.search).get(PARCEL_URL_PARAM);
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
}

export function writeParcelParam(ncp: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (ncp) url.searchParams.set(PARCEL_URL_PARAM, ncp);
    else url.searchParams.delete(PARCEL_URL_PARAM);
    if (url.toString() !== window.location.href) {
      window.history.replaceState(window.history.state, "", url.toString());
    }
  } catch {
    // sin soporte de History API: no se actualiza la URL
  }
}

// ─── Ficha de parcela ──────────────────────────────────────────────────────────

export interface ParcelInsight {
  ncp: string | null;
  zona: ZonaResumen | null;
  areaM2: number | null;
  /** m² edificables maximos = superficie x FOT maximo de la zona */
  potencialM2: number | null;
  inundacion: { afectacion: string; ratio: number | null } | null;
}

export function buildParcelInsight(
  props: Record<string, unknown>,
  zonaName: string | null,
  inundacion: Record<string, unknown> | null,
): ParcelInsight {
  const areaRaw = Number(props.AREA);
  const areaM2 = Number.isFinite(areaRaw) && areaRaw > 0 ? areaRaw : null;
  const zona = getZonaResumen(zonaName);
  const potencialM2 = areaM2 != null && zona?.fotMax != null ? areaM2 * zona.fotMax : null;
  const ratioRaw = inundacion ? Number(inundacion.inund_ratio) : NaN;
  return {
    ncp: props.NCP != null ? String(props.NCP) : null,
    zona,
    areaM2,
    potencialM2,
    inundacion: inundacion
      ? {
          afectacion: String(inundacion.inund_afectacion ?? "sin dato"),
          ratio: Number.isFinite(ratioRaw) ? ratioRaw : null,
        }
      : null,
  };
}

// ─── Explorar: pintar parcelas por indicador ──────────────────────────────────

export type ExploreIndicator = "zona" | "fot" | "potencial" | "superficie" | "inundacion";

export const EXPLORE_INDICATORS: Array<{ id: ExploreIndicator; label: string; desc: string }> = [
  { id: "zona", label: "Zona", desc: "Zona urbanística (Ord. 130/22)" },
  { id: "fot", label: "FOT", desc: "FOT máximo de la zona" },
  { id: "potencial", label: "m² edificables", desc: "Superficie × FOT máximo" },
  { id: "superficie", label: "Superficie", desc: "Superficie de la parcela" },
  { id: "inundacion", label: "Inundación", desc: "Afectación por cota +10 m" },
];

export interface LegendItem { color: string; label: string }

const RAMP = ["#1e3a5f", "#1d6fa3", "#22a6b3", "#7bd389", "#f2e94e", "#f59e0b", "#ef4444"];

function classBreaks(values: number[], n: number): number[] {
  const sorted = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return [];
  const breaks: number[] = [];
  for (let i = 1; i < n; i++) breaks.push(sorted[Math.floor((i / n) * (sorted.length - 1))]);
  return Array.from(new Set(breaks));
}

function fmtNum(n: number): string {
  return n >= 100 ? Math.round(n).toLocaleString("es-AR") : n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
}

function rampFor(values: number[], unit: string): { colorOf: (v: number | null) => string | null; legend: LegendItem[] } {
  const breaks = classBreaks(values, 6);
  const colors = RAMP.slice(0, breaks.length + 1);
  const colorOf = (v: number | null) => {
    if (v == null || !Number.isFinite(v)) return null;
    let i = 0;
    while (i < breaks.length && v > breaks[i]) i++;
    return colors[i];
  };
  const legend: LegendItem[] = colors.map((c, i) => {
    const lo = i === 0 ? null : breaks[i - 1];
    const hi = i < breaks.length ? breaks[i] : null;
    const label = lo == null ? `≤ ${fmtNum(hi!)}${unit}` : hi == null ? `> ${fmtNum(lo)}${unit}` : `${fmtNum(lo)} – ${fmtNum(hi)}${unit}`;
    return { color: c, label };
  });
  return { colorOf, legend };
}

export interface ExploreResult {
  colorByIndex: Array<string | null>;
  legend: LegendItem[];
  note?: string;
}

export function computeExplore(
  indicator: ExploreIndicator,
  parcels: FeatureCollection,
  zonaOf: (index: number) => string | null,
  inundacionByNcp: Map<string, Record<string, unknown>>,
  zonaColor: (zona: string) => string,
): ExploreResult {
  const feats = parcels.features;
  const area = (i: number) => {
    const a = Number(feats[i].properties?.AREA);
    return Number.isFinite(a) && a > 0 ? a : null;
  };

  if (indicator === "zona") {
    const seen = new Map<string, string>();
    const colorByIndex = feats.map((_: unknown, i: number) => {
      const z = zonaOf(i);
      if (!z) return null;
      const c = zonaColor(z);
      seen.set(z, c);
      return c;
    });
    return {
      colorByIndex,
      legend: Array.from(seen.entries()).sort().map(([z, c]) => ({ color: c, label: z })),
    };
  }

  if (indicator === "inundacion") {
    const palette: Record<string, string> = { total: "#ef4444", parcial: "#f59e0b" };
    const colorByIndex = feats.map((f) => {
      const ncp = f.properties?.NCP != null ? String(f.properties.NCP) : "";
      const rec = inundacionByNcp.get(ncp);
      if (!rec) return null;
      const af = String(rec.inund_afectacion ?? "").toLowerCase();
      return palette[af] ?? "#fbbf24";
    });
    return {
      colorByIndex,
      legend: [
        { color: palette.total, label: "Afectación total" },
        { color: palette.parcial, label: "Afectación parcial" },
      ],
      note: "Parcelas con terreno bajo la cota +10 m (curvas de nivel municipales).",
    };
  }

  const valueOf = (i: number): number | null => {
    if (indicator === "superficie") return area(i);
    const fot = getZonaResumen(zonaOf(i))?.fotMax ?? null;
    if (indicator === "fot") return fot;
    const a = area(i);
    return a != null && fot != null ? a * fot : null;
  };
  const values = feats.map((_: unknown, i: number) => valueOf(i));
  const unit = indicator === "fot" ? "" : " m²";
  const { colorOf, legend } = rampFor(values.filter((v): v is number => v != null), unit);
  return {
    colorByIndex: values.map((v) => colorOf(v)),
    legend,
    note: indicator === "potencial"
      ? "Estimación orientativa: no descuenta lo ya construido ni retiros. La categoría exacta dentro de la zona se verifica en el trámite."
      : indicator === "fot"
        ? "Si la zona tiene varias categorías se usa el FOT más alto."
        : undefined,
  };
}

// ─── Arbolado: medidas de copa y cobertura ────────────────────────────────────

function ringAreaM2(ring: number[][]): number {
  if (!ring || ring.length < 3) return 0;
  const LAT = 111320;
  const lat0 = ring.reduce((s, c) => s + c[1], 0) / ring.length;
  const LNG = LAT * Math.cos(lat0 * Math.PI / 180);
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[j][0] * LNG) * (ring[i][1] * LAT) - (ring[i][0] * LNG) * (ring[j][1] * LAT);
  }
  return Math.abs(a / 2);
}

/** Las copas de arbol.geojson vienen como contornos cerrados (LineString). */
export function crownRing(geometry: Geometry | null | undefined): number[][] | null {
  if (!geometry) return null;
  if (geometry.type === "Polygon") return geometry.coordinates[0] ?? null;
  if (geometry.type === "LineString") {
    const c = geometry.coordinates;
    if (c.length < 4) return null;
    const first = c[0], last = c[c.length - 1];
    const closed = Math.abs(first[0] - last[0]) < 1e-9 && Math.abs(first[1] - last[1]) < 1e-9;
    return closed ? c : null;
  }
  return null;
}

export function crownMetrics(geometry: Geometry | null | undefined): { areaM2: number; diametroM: number } | null {
  const ring = crownRing(geometry);
  if (!ring) return null;
  const areaM2 = ringAreaM2(ring);
  if (!(areaM2 > 0)) return null;
  return { areaM2, diametroM: 2 * Math.sqrt(areaM2 / Math.PI) };
}

export interface CoverageCell {
  bounds: [[number, number], [number, number]]; // [[south, west], [north, east]]
  coberturaPct: number;
  copasM2: number;
  copas: number;
}

function pip(x: number, y: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Cobertura de copas por celdas de `cellM` metros. Los poligonos de arbol.shp
 * van desde una copa suelta hasta arboledas de varias hectareas, asi que la
 * superficie se reparte con un muestreo regular de `stepM` metros (cada punto
 * dentro de una copa suma stepM² a la celda que lo contiene).
 */
export function computeCanopyGrid(data: FeatureCollection, cellM = 100, stepM = 10): { cells: CoverageCell[]; totalCopasM2: number; copas: number } {
  const rings: number[][][] = [];
  for (const f of data.features) {
    const ring = crownRing(f.geometry);
    if (ring && ringAreaM2(ring) > 0) rings.push(ring);
  }
  if (!rings.length) return { cells: [], totalCopasM2: 0, copas: 0 };
  let minLat = Infinity, minLng = Infinity, sumLat = 0, nPts = 0;
  for (const r of rings) for (const c of r) {
    if (c[1] < minLat) minLat = c[1];
    if (c[0] < minLng) minLng = c[0];
    sumLat += c[1]; nPts++;
  }
  const lat0 = sumLat / nPts;
  const mLat = 111320, mLng = 111320 * Math.cos(lat0 * Math.PI / 180);
  const sLat = stepM / mLat, sLng = stepM / mLng;
  const perCell = Math.round(cellM / stepM);
  const sampleArea = stepM * stepM;
  const acc = new Map<string, { a: number; n: Set<number>; i: number; j: number }>();
  let total = 0;
  rings.forEach((ring, idx) => {
    let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
    for (const c of ring) { if (c[1] < s) s = c[1]; if (c[1] > n) n = c[1]; if (c[0] < w) w = c[0]; if (c[0] > e) e = c[0]; }
    const i0 = Math.floor((s - minLat) / sLat), i1 = Math.ceil((n - minLat) / sLat);
    const j0 = Math.floor((w - minLng) / sLng), j1 = Math.ceil((e - minLng) / sLng);
    let hits = 0;
    for (let i = i0; i <= i1; i++) {
      const y = minLat + (i + 0.5) * sLat;
      for (let j = j0; j <= j1; j++) {
        const x = minLng + (j + 0.5) * sLng;
        if (!pip(x, y, ring)) continue;
        hits++;
        const ci = Math.floor(i / perCell), cj = Math.floor(j / perCell);
        const k = `${ci}:${cj}`;
        const cur = acc.get(k) ?? { a: 0, n: new Set<number>(), i: ci, j: cj };
        cur.a += sampleArea; cur.n.add(idx);
        acc.set(k, cur);
      }
    }
    // Copas mas chicas que la grilla de muestreo: se asignan enteras a su centro.
    if (hits === 0) {
      let sx = 0, sy = 0;
      for (const c of ring) { sx += c[0]; sy += c[1]; }
      const ci = Math.floor(Math.floor((sy / ring.length - minLat) / sLat) / perCell);
      const cj = Math.floor(Math.floor((sx / ring.length - minLng) / sLng) / perCell);
      const k = `${ci}:${cj}`;
      const cur = acc.get(k) ?? { a: 0, n: new Set<number>(), i: ci, j: cj };
      const a = ringAreaM2(ring);
      cur.a += a; cur.n.add(idx); total += a;
      acc.set(k, cur);
    } else {
      total += hits * sampleArea;
    }
  });
  const dLatCell = perCell * sLat, dLngCell = perCell * sLng;
  const cellArea = (perCell * stepM) ** 2;
  const cells: CoverageCell[] = Array.from(acc.values()).map(({ a, n, i, j }) => {
    const s = minLat + i * dLatCell, w = minLng + j * dLngCell;
    return {
      bounds: [[s, w], [s + dLatCell, w + dLngCell]],
      coberturaPct: Math.min(100, (a / cellArea) * 100),
      copasM2: a,
      copas: n.size,
    };
  });
  return { cells, totalCopasM2: total, copas: rings.length };
}

export const CANOPY_LEGEND: LegendItem[] = [
  { color: "#d9f99d", label: "< 5 %" },
  { color: "#86efac", label: "5 – 10 %" },
  { color: "#22c55e", label: "10 – 20 %" },
  { color: "#15803d", label: "20 – 35 %" },
  { color: "#14532d", label: "> 35 %" },
];

export function canopyColor(pct: number): string {
  if (pct < 5) return CANOPY_LEGEND[0].color;
  if (pct < 10) return CANOPY_LEGEND[1].color;
  if (pct < 20) return CANOPY_LEGEND[2].color;
  if (pct < 35) return CANOPY_LEGEND[3].color;
  return CANOPY_LEGEND[4].color;
}
