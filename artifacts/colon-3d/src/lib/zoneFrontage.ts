// Zona de aplicación por frentes de parcela (Texto ordenado Ord. 130, mod. Ord. 2/2025).
//
// - Art. 22 (Zona Centro): los límites son ejes de calle y "establecen los
//   indicadores para el uso del suelo en ambos frentes de calle". Una parcela
//   que da a una calle límite de la Zona Centro toma, sobre ese frente, los
//   indicadores de Centro (sin retiro de línea municipal), aunque su centro
//   caiga del otro lado del eje.
// - Glosario (F.O.S. / F.O.T.) y "Lotes en esquinas": si los frentes de una
//   parcela (esquina o pasante) quedan en zonas con indicadores distintos, se
//   aplica el promedio ponderado por la longitud de cada frente.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FeatureCollection = { features: Array<{ geometry: any; properties?: Record<string, any> | null }> };

const CELL_M = 60;
/** Distancia máxima del borde de la parcela al eje de calle para ser frente (media calzada + vereda). */
const MAX_FRONT_DIST_M = 17;
/** Ángulo máximo entre el lado de la parcela y el eje de calle. */
const MAX_ANGLE_DEG = 22;
/** Distancia a cada lado del eje para consultar la zona. */
const SIDE_SAMPLE_M = 10;
const MIN_EDGE_M = 1.5;

interface Seg { ax: number; ay: number; bx: number; by: number; name: string }

export interface StreetIndex {
  lng0: number;
  lat0: number;
  mx: number;
  my: number;
  grid: Map<string, Seg[]>;
}

export function buildStreetIndex(calles: FeatureCollection): StreetIndex | null {
  const lines: Array<{ coords: number[][]; name: string }> = [];
  for (const f of calles.features) {
    const g = f.geometry;
    const name = String(f.properties?.CALLE ?? "").replace(/^CALLE\s+/i, "").trim();
    if (!g) continue;
    if (g.type === "LineString") lines.push({ coords: g.coordinates, name });
    else if (g.type === "MultiLineString") for (const c of g.coordinates) lines.push({ coords: c, name });
  }
  if (!lines.length) return null;
  let sx = 0, sy = 0, n = 0;
  for (const l of lines) for (const c of l.coords) { sx += c[0]; sy += c[1]; n++; }
  const lng0 = sx / n, lat0 = sy / n;
  const my = 111320, mx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const grid = new Map<string, Seg[]>();
  for (const l of lines) {
    for (let i = 0; i < l.coords.length - 1; i++) {
      const s: Seg = {
        ax: (l.coords[i][0] - lng0) * mx, ay: (l.coords[i][1] - lat0) * my,
        bx: (l.coords[i + 1][0] - lng0) * mx, by: (l.coords[i + 1][1] - lat0) * my,
        name: l.name,
      };
      const x0 = Math.floor((Math.min(s.ax, s.bx) - MAX_FRONT_DIST_M) / CELL_M);
      const x1 = Math.floor((Math.max(s.ax, s.bx) + MAX_FRONT_DIST_M) / CELL_M);
      const y0 = Math.floor((Math.min(s.ay, s.by) - MAX_FRONT_DIST_M) / CELL_M);
      const y1 = Math.floor((Math.max(s.ay, s.by) + MAX_FRONT_DIST_M) / CELL_M);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
        const k = `${gx}:${gy}`;
        const arr = grid.get(k);
        if (arr) arr.push(s); else grid.set(k, [s]);
      }
    }
  }
  return { lng0, lat0, mx, my, grid };
}

function nearestOnSeg(px: number, py: number, s: Seg): { x: number; y: number; d: number } {
  const dx = s.bx - s.ax, dy = s.by - s.ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - s.ax) * dx + (py - s.ay) * dy) / len2)) : 0;
  const x = s.ax + dx * t, y = s.ay + dy * t;
  return { x, y, d: Math.hypot(px - x, py - y) };
}

export interface Frontage {
  calle: string;
  longitudM: number;
  /** Zona cuyos indicadores rigen sobre este frente. */
  zona: string | null;
  /** True si el frente toma Zona Centro por dar a una calle límite (ambos frentes). */
  porLimiteCentro: boolean;
}

/**
 * Detecta los frentes de una parcela (lados paralelos y cercanos a un eje de
 * calle) y asigna a cada uno la zona que rige según la ordenanza.
 */
export function detectFrontages(
  ring: number[][],
  idx: StreetIndex,
  zonaAt: (lng: number, lat: number) => string | null,
  zonaParcela: string | null,
): Frontage[] {
  const { lng0, lat0, mx, my, grid } = idx;
  const pts = ring.map(c => [(c[0] - lng0) * mx, (c[1] - lat0) * my]);
  const byStreet = new Map<string, { len: number; zonas: Map<string, number>; centro: boolean }>();
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < MIN_EDGE_M) continue;
    const mxp = (x1 + x2) / 2, myp = (y1 + y2) / 2;
    const cell = grid.get(`${Math.floor(mxp / CELL_M)}:${Math.floor(myp / CELL_M)}`);
    if (!cell) continue;
    let best: { s: Seg; x: number; y: number; d: number } | null = null;
    for (const s of cell) {
      const r = nearestOnSeg(mxp, myp, s);
      if (r.d > MAX_FRONT_DIST_M) continue;
      const a1 = Math.atan2(y2 - y1, x2 - x1), a2 = Math.atan2(s.by - s.ay, s.bx - s.ax);
      let da = Math.abs(((a1 - a2) * 180) / Math.PI) % 180;
      if (da > 90) da = 180 - da;
      if (da > MAX_ANGLE_DEG) continue;
      if (!best || r.d < best.d) best = { s, ...r };
    }
    if (!best) continue;
    // Muestras a ambos lados del eje: lado de la parcela y vereda de enfrente.
    const nxRaw = mxp - best.x, nyRaw = myp - best.y;
    const nl = Math.hypot(nxRaw, nyRaw) || 1;
    const nx = nxRaw / nl, ny = nyRaw / nl;
    const toLngLat = (x: number, y: number): [number, number] => [x / mx + lng0, y / my + lat0];
    const [la, pa] = toLngLat(best.x + nx * SIDE_SAMPLE_M, best.y + ny * SIDE_SAMPLE_M);
    const [lb, pb] = toLngLat(best.x - nx * SIDE_SAMPLE_M, best.y - ny * SIDE_SAMPLE_M);
    const zPropio = zonaAt(la, pa) ?? zonaParcela;
    const zEnfrente = zonaAt(lb, pb);
    const centro = zPropio !== "CENTRO" && zEnfrente === "CENTRO";
    const zona = zPropio === "CENTRO" || zEnfrente === "CENTRO" ? "CENTRO" : zPropio;
    const key = best.s.name || "(sin nombre)";
    const cur = byStreet.get(key) ?? { len: 0, zonas: new Map<string, number>(), centro: false };
    cur.len += len;
    if (zona) cur.zonas.set(zona, (cur.zonas.get(zona) ?? 0) + len);
    cur.centro = cur.centro || centro;
    byStreet.set(key, cur);
  }
  return Array.from(byStreet.entries()).map(([calle, v]) => {
    let zona: string | null = null, maxLen = -1;
    v.zonas.forEach((l, z) => { if (l > maxLen) { maxLen = l; zona = z; } });
    return { calle, longitudM: v.len, zona: zona ?? zonaParcela, porLimiteCentro: v.centro && zona === "CENTRO" };
  });
}

/** Longitud de frente por zona (para el promedio ponderado). */
export function frontageWeights(frentes: Frontage[], zonaParcela: string | null): Map<string, number> {
  const w = new Map<string, number>();
  for (const f of frentes) if (f.zona) w.set(f.zona, (w.get(f.zona) ?? 0) + f.longitudM);
  if (!w.size && zonaParcela) w.set(zonaParcela, 1);
  return w;
}
