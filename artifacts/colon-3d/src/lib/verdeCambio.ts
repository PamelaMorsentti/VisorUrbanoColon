// Cambio de cobertura verde por manzana entre veranos 2018–19 y 2025–26 (Sentinel-2).
// Datos: public/data/verde_manzana.json (generado con scripts/arbolado/verde_sentinel2.py).
import type { LegendItem } from "@/lib/parcelInsights";

export interface VerdeManzana {
  n: number;      // píxeles de 10 m dentro de la manzana
  v19: number;    // % de píxeles con NDVI ≥ 0,6 en 2018–19
  v26: number;    // % en 2025–26
  d: number;      // diferencia en puntos porcentuales
  nd19: number;   // NDVI medio 2018–19
  nd26: number;   // NDVI medio 2025–26
  arb: number;    // copas de la capa "Arbolado detectado (IA)" dentro de la manzana
  ob?: number;    // obras con visado 2019–2026
  obn?: number;   // de ellas, obra nueva
  m2?: number;    // m² declarados en esas obras
}

export interface VerdeData {
  meta: { fuente: string; escenas_2019: string[]; escenas_2026: string[]; umbral_ndvi: number; nota: string };
  manzanas: Record<string, VerdeManzana>;
}

export const VERDE_LEGEND: LegendItem[] = [
  { color: "#b91c1c", label: "Pérdida fuerte (≤ −10 pts)" },
  { color: "#f87171", label: "Pérdida (−10 a −4 pts)" },
  { color: "#e5e7eb", label: "Sin cambio claro (±4 pts)" },
  { color: "#86efac", label: "Ganancia (4 a 10 pts)" },
  { color: "#15803d", label: "Ganancia fuerte (≥ 10 pts)" },
];

export function verdeColor(d: number): string {
  if (d <= -10) return VERDE_LEGEND[0].color;
  if (d < -4) return VERDE_LEGEND[1].color;
  if (d <= 4) return VERDE_LEGEND[2].color;
  if (d < 10) return VERDE_LEGEND[3].color;
  return VERDE_LEGEND[4].color;
}

export interface VerdeStats {
  manzanas: number;
  perdida: number;
  ganancia: number;
  verde19: number;
  verde26: number;
  // Casco urbano: manzanas de hasta 2 ha (≤ 200 píxeles de 10 m), sin chacras ni quintas.
  casco: { manzanas: number; perdida: number; ganancia: number; verde19: number; verde26: number };
  loading: boolean;
}

export const CASCO_MAX_PX = 200;

function resumen(vals: VerdeManzana[]) {
  // Promedio ponderado por superficie (píxeles) de cada manzana.
  let px = 0, s19 = 0, s26 = 0, perdida = 0, ganancia = 0;
  for (const v of vals) {
    px += v.n; s19 += v.v19 * v.n; s26 += v.v26 * v.n;
    if (v.d < -4) perdida++;
    else if (v.d > 4) ganancia++;
  }
  return { manzanas: vals.length, perdida, ganancia, verde19: px ? s19 / px : 0, verde26: px ? s26 / px : 0 };
}

export function verdeStats(data: VerdeData): VerdeStats {
  const vals = Object.values(data.manzanas);
  return { ...resumen(vals), casco: resumen(vals.filter((v) => v.n <= CASCO_MAX_PX)), loading: false };
}
