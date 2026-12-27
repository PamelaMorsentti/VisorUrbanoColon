import { supabase } from "@/lib/supabase";

export interface ObraFila {
  id: string;
  legajo: string | null;
  expediente: string | null;
  fecha_visado: string | null;
  tipo: string | null;
  destino_uso: string | null;
  propietario: string | null;
  profesional: string | null;
  constructor: string | null;
  ubicacion: string | null;
  direccion_obra: string | null;
  ncp: string | null;
  zonificacion: string | null;
  m2_a_construir: number | null;
  m2_relevado: number | null;
  m2_total: number | null;
  lon: number | null;
  lat: number | null;
  origen: string | null;
  actualizado_at: string | null;
  /** Datos de la planilla y de la capa para ubicar a mano (manzana, parcela, partida, etc.). */
  planilla?: Record<string, unknown> | null;
  anio?: number | null;
  estado?: string | null;
  condicion?: string | null;
  m2_antecedente?: number | null;
  /** Parcelas del legajo (una por fila de la planilla). */
  parcelas?: ParcelaObra[] | null;
}

export interface ParcelaObra {
  id: string;
  orden: number;
  ncp?: string | null;
  partida_municipal?: string | null;
  partida_provincial?: string | null;
  plano_mensura?: string | null;
  concesion?: string | null;
  ex_quinta?: string | null;
  manzana?: string | null;
  parcela?: string | null;
  ubicacion?: string | null;
  zonificacion?: string | null;
  m2_antecedente_vivienda?: number | null;
  m2_antecedente_local?: number | null;
  m2_relevado_vivienda?: number | null;
  m2_relevado_local?: number | null;
  m2_a_construir_vivienda?: number | null;
  m2_a_construir_local?: number | null;
  terreno?: number | null;
  fos?: number | null;
  fot?: number | null;
  observaciones?: string | null;
  lon?: number | null;
  lat?: number | null;
  ubicado_por?: string | null;
  nomenclatura?: Record<string, number> | null;
}

/** Datos de una parcela en el formato que usa el selector de mapa. */
export function parcelaParaSelector(p: ParcelaObra): Record<string, unknown> {
  const o: Record<string, unknown> = {
    manzana: p.manzana, parcela: p.parcela, ex_quinta: p.ex_quinta, concesion: p.concesion,
    partida_municipal: p.partida_municipal, partida_provincial: p.partida_provincial,
    plano_de_mensura: p.plano_mensura, ubicacion_planilla: p.ubicacion, ubicado_por: p.ubicado_por,
  };
  if (p.nomenclatura) o.nomenclatura = p.nomenclatura;
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ""));
}

export async function ubicarParcela(id: string, ncp: string | null, lon: number | null, lat: number | null, motivo: string): Promise<void> {
  const { error } = await supabase.rpc("obra_parcela_ubicar", {
    p_parcela_id: id, p_ncp: ncp, p_lon: lon, p_lat: lat, p_motivo: motivo || null,
  });
  if (error) throw err(error);
  invalidarCapaObras();
}

export interface CambioObra {
  campo: string;
  anterior: string | null;
  nuevo: string | null;
  usuario: string;
  motivo: string | null;
  fecha: string;
}

/** Campos editables del formulario (todos como texto). */
export type ObraForm = Record<
  "legajo" | "expediente" | "fecha_visado" | "tipo" | "destino_uso" | "propietario" | "profesional"
  | "constructor" | "ubicacion" | "direccion_obra" | "ncp" | "zonificacion" | "m2_a_construir"
  | "m2_relevado" | "m2_total" | "lon" | "lat",
  string
>;

export const OBRA_FORM_VACIA: ObraForm = {
  legajo: "", expediente: "", fecha_visado: "", tipo: "", destino_uso: "", propietario: "",
  profesional: "", constructor: "", ubicacion: "", direccion_obra: "", ncp: "", zonificacion: "",
  m2_a_construir: "", m2_relevado: "", m2_total: "", lon: "", lat: "",
};

export function filaAForm(o: ObraFila): ObraForm {
  const s = (v: unknown) => (v == null ? "" : String(v));
  return {
    legajo: s(o.legajo), expediente: s(o.expediente), fecha_visado: s(o.fecha_visado).slice(0, 10),
    tipo: s(o.tipo), destino_uso: s(o.destino_uso), propietario: s(o.propietario),
    profesional: s(o.profesional), constructor: s(o.constructor), ubicacion: s(o.ubicacion),
    direccion_obra: s(o.direccion_obra), ncp: s(o.ncp), zonificacion: s(o.zonificacion),
    m2_a_construir: s(o.m2_a_construir), m2_relevado: s(o.m2_relevado), m2_total: s(o.m2_total),
    lon: o.lon == null ? "" : o.lon.toFixed(7), lat: o.lat == null ? "" : o.lat.toFixed(7),
  };
}

/** "1.234,5" o "556,045" → "1234.5" / "556.045" (para enviar a la base). */
export function normalizarNumero(v: string): string {
  const t = v.trim().replace(/\s+/g, "").replace(/(m2|m²)$/i, "");
  if (!t) return "";
  if (t.includes(",") && t.includes(".")) {
    return t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  }
  return t.replace(",", ".");
}

function err(e: { message?: string; code?: string } | null): Error {
  if (e?.code === "42501") return new Error(e.message || "Sin permiso para esta acción.");
  if (/fetch/i.test(e?.message ?? "")) return new Error("No se pudo conectar con la base de datos.");
  return new Error(e?.message || "Error en la base de datos");
}

export async function buscarObras(q: string, limite = 100): Promise<ObraFila[]> {
  const { data, error } = await supabase.rpc("obras_buscar", { p_q: q || null, p_limite: limite });
  if (error) throw err(error);
  return (data ?? []) as ObraFila[];
}

export async function guardarObra(id: string | null, form: ObraForm, motivo: string): Promise<string> {
  const datos: Record<string, string> = { ...form };
  for (const k of ["m2_a_construir", "m2_relevado", "m2_total", "lon", "lat"] as const) {
    datos[k] = normalizarNumero(form[k]);
  }
  const { data, error } = await supabase.rpc("obra_guardar", { p_id: id, p_datos: datos, p_motivo: motivo || null });
  if (error) throw err(error);
  invalidarCapaObras();
  return String(data);
}

export async function borrarObra(id: string, motivo: string): Promise<void> {
  const { error } = await supabase.rpc("obra_borrar", { p_id: id, p_motivo: motivo });
  if (error) throw err(error);
  invalidarCapaObras();
}

export async function historialObra(id: string): Promise<CambioObra[]> {
  const { data, error } = await supabase.rpc("obra_historial", { p_id: id });
  if (error) throw err(error);
  return (data ?? []) as CambioObra[];
}

// Caché de la capa (≈0,6 MB comprimida): una descarga por visita y usuario, renovada cada
// 10 minutos o al guardar/borrar una obra. Evita gastar la transferencia del plan de Supabase
// cada vez que se cambia un filtro del mapa.
const MAPA_TTL_MS = 10 * 60 * 1000;
let mapaCache: { clave: string; hora: number; datos: Promise<GeoJSON.FeatureCollection | null> } | null = null;

export function invalidarCapaObras() {
  mapaCache = null;
}

/** Capa de obras del mapa desde Supabase (todos los usuarios; datos personales solo con rol). */
export async function obrasMapa(): Promise<GeoJSON.FeatureCollection | null> {
  const { data: s } = await supabase.auth.getSession();
  const clave = s.session?.user.id ?? "anon";
  if (mapaCache && mapaCache.clave === clave && Date.now() - mapaCache.hora < MAPA_TTL_MS) return mapaCache.datos;
  const datos = (async () => {
    const { data, error } = await supabase.rpc("obras_mapa");
    if (error || !data) return null;
    const fc = data as GeoJSON.FeatureCollection;
    return Array.isArray(fc.features) && fc.features.length > 0 ? fc : null;
  })();
  mapaCache = { clave, hora: Date.now(), datos };
  datos.then(d => { if (!d && mapaCache?.datos === datos) mapaCache = null; }).catch(() => { mapaCache = null; });
  return datos;
}

export interface Tablero {
  actualizado: string;
  totales: Record<string, number | null>;
  por_anio: { anio: number; obras: number; m2: number; m2_relevado?: number; m2_antecedente?: number }[];
  por_destino: { nombre: string; obras: number; m2: number }[];
  por_zona: { nombre: string; obras: number; m2: number }[];
  por_origen: { nombre: string; obras: number; sin_punto: number }[];
  calidad: Record<string, number>;
  sin_ubicar: { id: string; legajo: string | null; anio: number | null; ubicacion: string | null; ncp: string | null }[];
  ultimos_cambios: { obra_id: string; legajo: string | null; campo: string; usuario: string; fecha: string; motivo: string | null }[];
  consultas: { email: string; tipo: string; clave: string | null; fecha: string }[] | null;
  consultas_por_usuario: { email: string; consultas: number; ultima: string }[] | null;
  borradas: number | null;
}

export async function tableroObras(): Promise<Tablero> {
  const { data, error } = await supabase.rpc("tablero_obras");
  if (error) throw err(error);
  return data as Tablero;
}

export interface ObraDuplicada {
  id: string;
  legajo: string | null;
  expediente: string | null;
  fecha_visado: string | null;
  tipo: string | null;
  destino_uso: string | null;
  ubicacion: string | null;
  ncp: string | null;
  m2_total: number | null;
  profesional: string | null;
  constructor: string | null;
  tiene_propietario: boolean;
  tiene_punto: boolean;
  origen: string | null;
  cambios: number;
}

export interface GrupoDuplicado {
  clave: string;
  criterio: string;
  cantidad: number;
  obras: ObraDuplicada[];
}

export async function obrasDuplicadas(limite = 200): Promise<GrupoDuplicado[]> {
  const { data, error } = await supabase.rpc("obras_duplicados", { p_limite: limite });
  if (error) throw err(error);
  return (data ?? []) as GrupoDuplicado[];
}

export async function cantidadDuplicados(): Promise<number | null> {
  const { data, error } = await supabase.rpc("obras_duplicados_cantidad");
  if (error) return null;
  return typeof data === "number" ? data : null;
}

export async function fusionarObras(conservar: string, borrar: string[], motivo: string): Promise<void> {
  const { error } = await supabase.rpc("obras_fusionar", { p_conservar: conservar, p_borrar: borrar, p_motivo: motivo || null });
  if (error) throw err(error);
  invalidarCapaObras();
}

export async function marcarNoDuplicado(clave: string): Promise<void> {
  const { error } = await supabase.rpc("obras_no_duplicado", { p_clave: clave });
  if (error) throw err(error);
}

export async function identicosCantidad(): Promise<{ grupos: number; obras_a_borrar: number } | null> {
  const { data, error } = await supabase.rpc("obras_identicos_cantidad");
  if (error || !data) return null;
  return data as { grupos: number; obras_a_borrar: number };
}

export async function fusionarIdenticas(): Promise<{ grupos: number; obras_borradas: number }> {
  const { data, error } = await supabase.rpc("obras_fusionar_identicas");
  if (error) throw err(error);
  invalidarCapaObras();
  return data as { grupos: number; obras_borradas: number };
}
