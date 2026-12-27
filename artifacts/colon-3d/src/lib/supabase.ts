import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// URL y clave publicable del proyecto: son públicas por diseño (van en el navegador).
// La protección real está en la base: funciones con control de rol y RLS.
// NUNCA poner aquí la clave secreta (sb_secret_… / service_role).
const env = (import.meta as unknown as {
  env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string };
}).env;

export const SUPABASE_URL = env.VITE_SUPABASE_URL || "https://ouxbeprpqngnrtxktmof.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  env.VITE_SUPABASE_ANON_KEY || "sb_publishable_Z4xYi9AszUjz8wPEFJKAIg_5sxMD0AM";

if (SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_") || /service_role/.test(SUPABASE_PUBLISHABLE_KEY)) {
  throw new Error("Configuración insegura: se cargó una clave secreta de Supabase en el navegador.");
}

export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "colon3d_supabase_auth" },
});

export interface TitularParcela {
  ncp: string;
  nombre: string | null;
  titularidad_clase: string | null;
  fuente: string | null;
}

export interface ObraDeParcela {
  legajo: string | null;
  expediente: string | null;
  fecha_visado: string | null;
  tipo: string | null;
  destino_uso: string | null;
  propietario: string | null;
  profesional: string | null;
  constructor: string | null;
  ubicacion: string | null;
  m2_total: number | null;
  /** 'exacta' o 'aproximada' (nomenclatura de la planilla sin sección). */
  coincidencia?: string | null;
  anio?: number | null;
  estado?: string | null;
  condicion?: string | null;
  parcelas_cantidad?: number | null;
  m2_antecedente_vivienda?: number | null;
  m2_antecedente_local?: number | null;
  m2_relevado_vivienda?: number | null;
  m2_relevado_local?: number | null;
  m2_a_construir_vivienda?: number | null;
  m2_a_construir_local?: number | null;
  fos?: number | null;
  fot?: number | null;
  terreno?: number | null;
  observaciones?: string | null;
}

function mensajeError(err: { message?: string; code?: string } | null): string {
  if (!err) return "Error desconocido";
  if (err.code === "42501") return "Tu usuario no tiene permiso para esta consulta.";
  if (/fetch/i.test(err.message ?? "")) return "No se pudo conectar con la base de datos.";
  return err.message || "Error al consultar la base";
}

export async function consultarTitular(ncp: string): Promise<TitularParcela[]> {
  const { data, error } = await supabase.rpc("titular_parcela", { p_ncp: ncp });
  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as TitularParcela[];
}

export async function consultarObrasDeParcela(ncp: string): Promise<ObraDeParcela[]> {
  const { data, error } = await supabase.rpc("obras_de_parcela", { p_ncp: ncp });
  if (error) throw new Error(mensajeError(error));
  return (data ?? []) as ObraDeParcela[];
}
