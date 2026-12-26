// Altura del río Uruguay en el puerto de Colón, de la tabla pública de la Prefectura Naval Argentina
// (contenidosweb.prefecturanaval.gob.ar/alturas). Se lee por el intermediario /prefectura-alturas
// (netlify.toml y vite.config.ts) porque el sitio no envía cabeceras CORS.
// Los datos de Prefectura son registros sin validar; no reemplazan los avisos oficiales.

export const COLON_ESTACION_ID = "710";
/** Cero de la escala de Colón en cota IGN, medido con GPS diferencial (INA-CARU, 2019). */
export const CERO_ESCALA_IGN = -0.26;
export const NIVEL_ALERTA = 7.1;
export const NIVEL_EVACUACION = 7.9;
/** Máxima registrada desde 1980 (serie INA/Prefectura): crecida de dic. 2015 – ene. 2016. */
export const NIVEL_RECORD = 10.41;
/** Crecida de 2009: 10,20 m el 03/12/2009 a las 12 h (informe de Prefectura Colón; evacuación del 22/11 al 14/12). */
export const NIVEL_2009 = 10.2;
/** Crecida de mayo de 2024: 9,70 m (Municipalidad de Colón, citada por Elonce, oct. 2026). */
export const NIVEL_2024 = 9.7;

export interface LecturaRio {
  altura: number;
  variacion: number | null;
  estado: string | null;
  fecha: string | null;
  alerta: number | null;
  evacuacion: number | null;
}

export interface PuntoHistorico { fecha: string; altura: number }

const PROXY = "/prefectura-alturas";

function num(s: string | null | undefined): number | null {
  if (!s) return null;
  const n = Number(s.replace(",", ".").trim());
  return Number.isFinite(n) ? n : null;
}

export async function fetchLecturaColon(): Promise<LecturaRio | null> {
  const res = await fetch(`${PROXY}/`, { cache: "no-store" });
  if (!res.ok) return null;
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  for (const tr of Array.from(doc.querySelectorAll("tr"))) {
    const puerto = tr.querySelector('th[data-label="Puerto:"]')?.textContent?.trim().toUpperCase();
    const rio = tr.querySelector('td[data-label="Río:"]')?.textContent?.trim().toUpperCase();
    if (puerto !== "COLON" || rio !== "URUGUAY") continue;
    const cell = (label: string) => tr.querySelector(`td[data-label="${label}"]`)?.textContent?.trim() ?? null;
    const altura = num(cell("Ultimo Registro:"));
    if (altura == null) return null;
    return {
      altura,
      variacion: num(cell("Variacion")),
      estado: cell("Estado:"),
      fecha: cell("Fecha Hora:"),
      alerta: num(cell("Alerta:")),
      evacuacion: num(cell("Evacuación:")),
    };
  }
  return null;
}

export async function fetchHistoricoColon(dias = 365): Promise<PuntoHistorico[]> {
  const res = await fetch(`${PROXY}/?page=historico&tiempo=${dias}&id=${COLON_ESTACION_ID}`, { cache: "no-store" });
  if (!res.ok) return [];
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  const out: PuntoHistorico[] = [];
  for (const tr of Array.from(doc.querySelectorAll("tr"))) {
    // Filas: # | "aaaa-mm-dd  hh:mm" | "4.88 Mts" (la página trae ~1 año, con algunos días de atraso)
    const tds = Array.from(tr.querySelectorAll("td, th")).map((td) => (td.textContent ?? "").replace(/\s+/g, " ").trim());
    const f = tds.map((t) => t.match(/^(\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))?$/)).find(Boolean);
    const a = tds.map((t) => t.match(/^(-?\d+(?:[.,]\d+)?) ?Mts$/i)).find(Boolean);
    if (f && a) {
      const altura = num(a[1]);
      if (altura != null) out.push({ fecha: `${f[1]} ${f[2] ?? ""}`.trim(), altura });
    }
  }
  return out.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}

export const cotaIgn = (alturaHidrometro: number) => alturaHidrometro + CERO_ESCALA_IGN;
