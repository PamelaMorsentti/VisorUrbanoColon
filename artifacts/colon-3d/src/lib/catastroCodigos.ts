// Códigos del catastro municipal de Colón (designaciones del área de Catastro).

/** Tipo de edificación (campo TIPO de Edif / Edif_PAlta). */
export const TIPO_EDIFICACION: Record<string, string> = {
  CC: "Cubierto chapa",
  SC: "Semicubierto chapa",
  CL: "Cubierto losa",
  SL: "Semicubierto losa",
  CT: "Cubierto teja",
  ST: "Semicubierto teja",
  GC: "Galpón cubierto",
  PI: "Pileta",
  EC: "En construcción",
  PA: "Patio abierto",
  SI: "Sin identificación",
  NJ: "No justipreciable",
  D: "Demolido",
};

/** Origen del dato (campo ORIGEN), según el sistema catastral municipal. */
export const ORIGEN_DATO: Record<string, string> = {
  C: "Censo",
  CM: "Certificado de mensura",
  M: "Municipio",
  "1": "Origen 1",
  "2": "Origen 2",
  "3": "Origen 3",
  PM: "Plano de mensura",
  PO: "Plano de obra",
  P: "Provincia",
  R: "Restitución",
};

function conNombre(cod: unknown, tabla: Record<string, string>): string | unknown {
  const k = String(cod ?? "").trim().toUpperCase();
  if (!k) return "No definido";
  return tabla[k] ? `${k} — ${tabla[k]}` : `${k} (código sin definir)`;
}

export const tipoEdificacionLabel = (cod: unknown) => conNombre(cod, TIPO_EDIFICACION);
export const origenDatoLabel = (cod: unknown) => conNombre(cod, ORIGEN_DATO);
