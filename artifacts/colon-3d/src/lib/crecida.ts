// Simulación de crecida del río Uruguay (scripts/crecida/crecida.py): para cada altura del hidrómetro de
// Colón (5,0 a 11,0 m, paso 0,1 m) se inunda el terreno por debajo de la cota del agua (IGN) conectado al río.
// MDT de 5 m de las curvas de nivel municipales. Modelo de "bañera": no considera defensas, desagües ni la
// dinámica de la crecida.
import type { LegendItem } from "@/lib/parcelInsights";

export interface CrecidaData {
  meta: { cero_ign: number; niveles: [number, number, number]; fuente: string; nota: string; png_bounds: [[number, number], [number, number]] };
  parcelas: Record<string, { o: number; f: number[] }>;
  manzanas: Record<string, { o: number; f: number[] }>;
}

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");
let cache: Promise<CrecidaData | null> | null = null;
let nivelesCache: Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> | null = null;

export function loadCrecidaData(): Promise<CrecidaData | null> {
  if (!cache) {
    cache = fetch(`${BASE_PATH}/data/crecida.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    cache.then((d) => { if (!d) cache = null; });
  }
  return cache;
}

/** Raster con el índice del primer nivel que inunda cada celda (255 = nunca), en EPSG:3857. */
export function loadCrecidaNiveles(): Promise<{ data: Uint8ClampedArray; w: number; h: number } | null> {
  if (!nivelesCache) {
    nivelesCache = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width; c.height = img.height;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        resolve({ data: ctx.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height });
      };
      img.onerror = () => resolve(null);
      img.src = `${BASE_PATH}/data/crecida_nivel.png`;
    });
    nivelesCache.then((d) => { if (!d) nivelesCache = null; });
  }
  return nivelesCache;
}

export const NIVEL_MIN = 5.0;
export const NIVEL_MAX = 11.0;
export const nivelIndex = (h: number) => Math.round((Math.min(Math.max(h, NIVEL_MIN), NIVEL_MAX) - NIVEL_MIN) / 0.1);

/** % de la superficie inundada para la altura dada (0 si no se afecta). */
export function pctInundado(rec: { o: number; f: number[] } | undefined, k: number): number {
  if (!rec || k < rec.o) return 0;
  return rec.f[Math.min(k - rec.o, rec.f.length - 1)];
}

/** Dibuja la mancha de agua para el nivel k en un canvas (azul semitransparente). */
export function renderMancha(n: { data: Uint8ClampedArray; w: number; h: number }, k: number): string {
  const c = document.createElement("canvas");
  c.width = n.w; c.height = n.h;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  const out = ctx.createImageData(n.w, n.h);
  for (let i = 0, j = 0; i < n.data.length; i += 4, j += 4) {
    const v = n.data[i];
    if (v !== 255 && v <= k) {
      // más oscuro donde el agua llegó antes (más profundidad)
      const prof = Math.min(1, (k - v) / 25);
      out.data[j] = 30; out.data[j + 1] = Math.round(120 - 60 * prof); out.data[j + 2] = 230;
      out.data[j + 3] = Math.round(110 + 90 * prof);
    }
  }
  ctx.putImageData(out, 0, 0);
  return c.toDataURL("image/png");
}

export const CRECIDA_LEGEND: LegendItem[] = [
  { color: "#1d4ed8", label: "Agua (más oscuro = más profundo)" },
  { color: "#ef4444", label: "Parcela ≥ 50 % bajo agua" },
  { color: "#f59e0b", label: "Parcela 10 – 50 %" },
  { color: "#fde047", label: "Parcela < 10 %" },
];

export function parcelaColor(pct: number): string | null {
  if (pct <= 0) return null;
  if (pct >= 50) return "#ef4444";
  if (pct >= 10) return "#f59e0b";
  return "#fde047";
}

export interface CrecidaStats { parcelas: number; mitad: number; manzanas: number; loading: boolean }
