// Impermeabilización estimada del suelo por parcela y manzana.
// Datos: public/data/impermeabilizacion.json (scripts/impermeabilizacion/imperm.py):
// techos del catastro municipal + fracción de vegetación Sentinel-2 (verano 2025–26).
import type { LegendItem } from "@/lib/parcelInsights";

export interface ImpermValor {
  s: number;  // m² analizados (sin agua)
  t: number;  // % techo (cubiertos y semicubiertos del catastro)
  p?: number; // % pileta
  v: number;  // % verde
  x: number;  // % sin vegetación fuera de techo (solados, cocheras, tierra compactada, suelo desnudo)
  c: number;  // coeficiente de escorrentía ponderado
}

export interface ImpermData {
  meta: { fuente: string; nota: string; coef_escorrentia: { techo: number; sin_vegetacion: number; verde: number } };
  parcelas: Record<string, ImpermValor>;
  manzanas: Record<string, ImpermValor>;
}

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");
let cache: Promise<ImpermData | null> | null = null;

export function loadImpermData(): Promise<ImpermData | null> {
  if (!cache) {
    cache = fetch(`${BASE_PATH}/data/impermeabilizacion.json`)
      .then((r) => (r.ok ? (r.json() as Promise<ImpermData>) : null))
      .catch(() => null);
    cache.then((d) => { if (!d) cache = null; });
  }
  return cache;
}

export const sellado = (v: ImpermValor) => v.t + (v.p ?? 0) + v.x;

export const IMPERM_LEGEND: LegendItem[] = [
  { color: "#15803d", label: "< 30 % sellado" },
  { color: "#a3e635", label: "30 – 50 %" },
  { color: "#facc15", label: "50 – 65 %" },
  { color: "#f97316", label: "65 – 80 %" },
  { color: "#b91c1c", label: "> 80 %" },
];

export function impermColor(pct: number): string {
  if (pct < 30) return IMPERM_LEGEND[0].color;
  if (pct < 50) return IMPERM_LEGEND[1].color;
  if (pct < 65) return IMPERM_LEGEND[2].color;
  if (pct < 80) return IMPERM_LEGEND[3].color;
  return IMPERM_LEGEND[4].color;
}

export interface ImpermResumen { manzanas: number; techo: number; verde: number; sinVeg: number; c: number }
export interface ImpermStats { casco: ImpermResumen; todo: ImpermResumen; loading: boolean }

// Casco urbano: manzanas de hasta 2 ha.
export const CASCO_MAX_M2 = 20000;

function resumen(vals: ImpermValor[]): ImpermResumen {
  let s = 0, t = 0, v = 0, x = 0, c = 0;
  for (const m of vals) { s += m.s; t += m.t * m.s; v += m.v * m.s; x += m.x * m.s; c += m.c * m.s; }
  const k = s || 1;
  return { manzanas: vals.length, techo: t / k, verde: v / k, sinVeg: x / k, c: c / k };
}

export function impermStats(d: ImpermData): ImpermStats {
  const vals = Object.values(d.manzanas);
  return { casco: resumen(vals.filter((m) => m.s <= CASCO_MAX_M2)), todo: resumen(vals), loading: false };
}

export function impermTooltip(v: ImpermValor): string {
  return (
    `Sellado estimado: ${sellado(v).toFixed(0)} %<br>` +
    `Techos ${v.t.toFixed(0)} %${v.p ? ` · Piletas ${v.p.toFixed(1)} %` : ""} · Sin vegetación ${v.x.toFixed(0)} % · Verde ${v.v.toFixed(0)} %<br>` +
    `Coef. de escorrentía C ≈ ${v.c.toFixed(2)} · ${Math.round(v.s).toLocaleString("es-AR")} m²`
  );
}
