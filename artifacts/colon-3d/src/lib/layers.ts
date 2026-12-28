export interface LayerDef {
  id: string;
  label: string;
  source: string;
  file: string;
  type: "fill" | "line" | "circle" | "fill-extrusion" | "symbol";
  color: string;
  defaultVisible: boolean;
  group: string;
  description?: string;
  lazy?: boolean;
  labelZoom?: number;
  adminOnly?: boolean;
  /** Colores por categoría, mostrados en el panel cuando la capa está activa */
  legend?: Array<{ color: string; label: string }>;
}

export const COLON_CENTER: [number, number] = [-58.1417, -32.2292];
export const COLON_ZOOM = 13.5;

export const ZONA_COLORS: Record<string, string> = {
  "CENTRO": "#e03030",
  "URBANA": "#ff5522",
  "PERIURBANA": "#90ee10",
  "PERIURBANA-AMP SERVICIOS": "#ff9922",
  "PERIURBANA-COL HUGHES": "#ff7755",
  "QUINTAS": "#ff80df",
  "CHACRAS": "#00ffbf",
  "INDUSTRIAL": "#ffee00",
  "MIXTA COMPLEMENTO AREA INDUSTR": "#5599ff",
  "AMORTIGUACION AMBIENTAL II": "#3366ff",
  "AREA PROTEGIDA NORTE": "#22aa00",
  "AREA PROTEGIDA SUR": "#33bb11",
  "RURAL": "#cc00cc",
  "": "#888888",
};

export const LAYERS: LayerDef[] = [
  {
    id: "municipio",
    label: "Jurisdicción Municipal",
    source: "municipio",
    file: "jurisdiccion_municipal.geojson",
    type: "line",
    color: "#60a5fa",
    defaultVisible: true,
    group: "Catastro",
    description: "Límite del ejido municipal y radio urbano de Colón",
  },
  {
    id: "seccion",
    label: "Secciones catastrales",
    source: "seccion",
    file: "seccion.geojson",
    type: "line",
    color: "#a78bfa",
    defaultVisible: false,
    group: "Catastro",
    description: "Secciones catastrales",
    labelZoom: 13,
  },
  {
    id: "grupo",
    label: "Grupos catastrales",
    source: "grupo",
    file: "grupo.geojson",
    type: "fill",
    color: "#7c3aed",
    defaultVisible: false,
    group: "Catastro",
    description: "Agrupación catastral de parcelas",
    labelZoom: 15,
  },
  {
    id: "barrios",
    label: "Barrios",
    source: "barrios",
    file: "barrios.geojson",
    type: "fill",
    color: "#3b82f6",
    defaultVisible: false,
    group: "Catastro",
    description: "Barrios y sectores urbanos",
    labelZoom: 13,
  },
  {
    id: "manzana",
    label: "Manzanas",
    source: "manzana",
    file: "manzana.geojson",
    type: "fill",
    color: "#374151",
    defaultVisible: false,
    group: "Catastro",
    description: "Manzanas del ejido urbano",
    labelZoom: 16,
  },
  {
    id: "parcela",
    label: "Parcelas",
    source: "parcela",
    file: "Parcela.geojson",
    type: "line",
    color: "#6b7280",
    defaultVisible: false,
    group: "Catastro",
    description: "División catastral de parcelas",
    lazy: true,
    labelZoom: 18,
  },
  {
    id: "parcela_titularidad",
    label: "Parcelas por titularidad",
    source: "parcela_titularidad",
    file: "Parcela.geojson",
    type: "fill",
    color: "#8b5cf6",
    defaultVisible: false,
    group: "Catastro",
    description: "Clasificacion tematica por titularidad segun NOMBRE (Municipalidad/Provincia/Nacion/Privado/Sin dato)",
    lazy: true,
    adminOnly: true,
  },
  {
    id: "calle",
    label: "Calles",
    source: "calle",
    file: "Calle.geojson",
    type: "line",
    color: "#9ca3af",
    defaultVisible: true,
    group: "Infraestructura",
    description: "Red vial urbana",
    labelZoom: 17,
  },
  {
    id: "vias",
    label: "Vías principales",
    source: "vias",
    file: "vias.geojson",
    type: "line",
    color: "#f59e0b",
    defaultVisible: false,
    group: "Infraestructura",
    description: "Vías de acceso y rutas principales",
  },
  {
    id: "pavimento",
    label: "Pavimento por cuadra",
    source: "pavimento",
    file: "pavimento.geojson",
    type: "line",
    color: "#64748b",
    defaultVisible: false,
    group: "Infraestructura",
    description: "351 cuadras pavimentadas (35,4 km) y 78 de ripio (6,4 km), según el plano municipal del 13/06/2023. Ubicación aproximada: el plano es esquemático.",
    legend: [
      { color: "#22c55e", label: "Hormigón · 3,0 km" }, { color: "#22d3ee", label: "Asfáltico · 4,5 km" },
      { color: "#e879f9", label: "Articulado · 9,0 km" }, { color: "#3b82f6", label: "En frío · 15,2 km" },
      { color: "#ef4444", label: "Caliente · 3,7 km" }, { color: "#a3a635", label: "Ripio · 6,4 km" },
    ],
  },
  {
    id: "red_agua",
    label: "Red de agua (plano municipal)",
    source: "red_agua",
    file: "red_agua.geojson",
    type: "line",
    color: "#3b82f6",
    defaultVisible: false,
    group: "Infraestructura",
    description: "137 km de cañerías con material, diámetro y año de ejecución (plano actualizado 29/11/2021). Ubicación aproximada: el plano es esquemático.",
    legend: [
      { color: "#3b82f6", label: "PVC · 106 km" }, { color: "#ef4444", label: "Asb. cemento · 27 km" },
      { color: "#a855f7", label: "Acero · 2,7 km" }, { color: "#f97316", label: "A ejecutar · 1,2 km" },
    ],
  },
  {
    id: "agua_instalaciones",
    label: "Instalaciones de agua (tanques y accesorios)",
    source: "agua_instalaciones",
    file: "agua_instalaciones.geojson",
    type: "circle",
    color: "#0ea5e9",
    defaultVisible: false,
    group: "Infraestructura",
    description: "Tanques elevados, accesorios de red (válvulas, hidrantes u otros) y llaves cerradas del plano de agua (ubicación aproximada)",
    legend: [
      { color: "#0ea5e9", label: "Tanque elevado · 6" }, { color: "#a855f7", label: "Accesorio · 268" },
      { color: "#ef4444", label: "Llave cerrada · 1" },
    ],
  },
  {
    id: "desagues_pluviales",
    label: "Desagües pluviales a cielo abierto",
    source: "desagues_pluviales",
    file: "desagues_pluviales.geojson",
    type: "line",
    color: "#3b82f6",
    defaultVisible: false,
    group: "Infraestructura",
    description: "Canales, zanjas, escurrimientos y puentes o alcantarillas de la restitución cartográfica municipal (2006). Verificar el estado actual.",
    legend: [
      { color: "#ef4444", label: "Canal · 92" }, { color: "#3b82f6", label: "Zanja / acequia · 353" },
      { color: "#22c55e", label: "Escurrimiento · 282" }, { color: "#f59e0b", label: "Puente / alcant. · 821" },
    ],
  },
  {
    id: "red_cloacal",
    label: "Red cloacal (plano municipal)",
    source: "red_cloacal",
    file: "red_cloacal.geojson",
    type: "line",
    color: "#22c55e",
    defaultVisible: false,
    group: "Infraestructura",
    description: "126 km de colectoras, impulsiones y cloaca máxima con año de ejecución (plano 01/06/2022). Ubicación aproximada: el plano es esquemático.",
    legend: [
      { color: "#22c55e", label: "Colectora · 111 km" }, { color: "#ef4444", label: "Impulsión · 7,7 km" },
      { color: "#a855f7", label: "Máxima · 2,2 km" }, { color: "#06b6d4", label: "Nexo · 1,2 km" },
      { color: "#94a3b8", label: "Sin conex. · 1,6 km" }, { color: "#f97316", label: "A ejecutar · 1,0 km" },
      { color: "#eab308", label: "Bombeo · 0,7 km" },
    ],
  },
  {
    id: "bocas_registro_cloaca",
    label: "Bocas de registro cloacales",
    source: "bocas_registro_cloaca",
    file: "bocas_registro_cloaca.geojson",
    type: "circle",
    color: "#15803d",
    defaultVisible: false,
    group: "Infraestructura",
    description: "739 bocas de registro del plano de red cloacal (ubicación aproximada)",
  },
  {
    id: "cordon_cuneta",
    label: "Cordón cuneta por cuadra",
    source: "cordon_cuneta",
    file: "cordon_cuneta.geojson",
    type: "line",
    color: "#2563eb",
    defaultVisible: false,
    group: "Infraestructura",
    description: "757 cuadras con cordón cuneta (75 km), con la obra y el año del plano municipal (actualizado 29/11/2021).",
    legend: [
      { color: "#06b6d4", label: "Sin año · 46,7 km" }, { color: "#facc15", label: "2005–09 · 8,7 km" },
      { color: "#22c55e", label: "2010–13 · 9,9 km" }, { color: "#f97316", label: "2014–17 · 7,2 km" },
      { color: "#ec4899", label: "2018–21 · 2,8 km" },
    ],
  },
  {
    id: "enersa_mt_13_2",
    label: "ENERSA MT 13.2 kV",
    source: "enersa_mt_13_2",
    file: "enersa_mt_13_2_colon.geojson",
    type: "line",
    color: "#facc15",
    defaultVisible: false,
    group: "Infraestructura",
    description: "ENERSA red de distribución 13.2 kV (recortada al ejido de Colón)",
  },
  {
    id: "enersa_mt_33",
    label: "ENERSA MT 33 kV",
    source: "enersa_mt_33",
    file: "enersa_mt_33_colon.geojson",
    type: "line",
    color: "#f97316",
    defaultVisible: false,
    group: "Infraestructura",
    description: "ENERSA líneas de 33 kV (recortadas al ejido de Colón)",
  },
  {
    id: "enersa_mt_132",
    label: "ENERSA AT 132 kV",
    source: "enersa_mt_132",
    file: "enersa_mt_132_colon.geojson",
    type: "line",
    color: "#ef4444",
    defaultVisible: false,
    group: "Infraestructura",
    description: "ENERSA líneas de alta tensión 132 kV (recortadas al ejido de Colón)",
  },
  {
    id: "bocas",
    label: "Bocas de tormenta",
    source: "bocas",
    file: "bocas.geojson",
    type: "circle",
    color: "#38bdf8",
    defaultVisible: false,
    group: "Infraestructura",
    description: "Bocas de acceso a red pluvial",
  },
  {
    id: "postes",
    label: "Postes",
    source: "postes",
    file: "postes.geojson",
    type: "circle",
    color: "#fbbf24",
    defaultVisible: false,
    group: "Infraestructura",
    description: "Postes de alumbrado y servicios",
    lazy: true,
  },
  {
    id: "hidro",
    label: "Hidrografía",
    source: "hidro",
    file: "hidro.geojson",
    type: "line",
    color: "#38bdf8",
    defaultVisible: false,
    group: "Topografía",
    description: "Cursos de agua e hidrografía",
  },
  {
    id: "cota10",
    label: "Curvas de nivel",
    source: "cota10",
    file: "c_nivel.geojson",
    type: "line",
    color: "#5eead4",
    defaultVisible: false,
    group: "Topografía",
    description: "Curvas de nivel altimétrica — Z=10 m destacada en naranja (c_nivel.shp)",
  },
  {
    id: "parcela_inundacion_cota10",
    label: "Parcelas afectadas por inundación (+10 m)",
    source: "parcela_inundacion_cota10",
    file: "parcela_inundacion_cota10.geojson",
    type: "fill",
    color: "#f97316",
    defaultVisible: false,
    group: "Topografía",
    description: "Parcelas total o parcialmente afectadas por áreas de inundación asociadas a cota +10 m (clasificación por porcentaje de intersección).",
  },
  {
    id: "registro_crecida_2009",
    label: "Registro crecida 2009 (fotos)",
    source: "registro_crecida_2009",
    file: "registro_crecida_2009.geojson",
    type: "circle",
    color: "#2563eb",
    defaultVisible: false,
    group: "Topografía",
    description: "Puntos fotografiados en la crecida de 2009 (27/11, río ≈ 9,86 m, con marcas de cota 10; y 04/12, después del pico de 10,20 m): azul = agua, celeste = borde del agua, gris = seco. Sirve para contrastar la simulación de crecida.",
  },
  {
    id: "edif",
    label: "Edificios (PB)",
    source: "edif",
    file: "Edif.geojson",
    type: "fill",
    color: "#6b7280",
    defaultVisible: false,
    group: "Edificios",
    description: "Edificaciones planta baja (Edif.shp)",
    lazy: true,
  },
  {
    id: "edif_palta",
    label: "Edif. Planta Alta",
    source: "edif_palta",
    file: "Edif_PAlta.geojson",
    type: "fill",
    color: "#d97706",
    defaultVisible: false,
    group: "Edificios",
    description: "Edificios de planta alta (Edif_PAlta.shp)",
  },
  {
    id: "espverde",
    label: "Espacios Verdes",
    source: "espverde",
    file: "EspVerde.geojson",
    type: "fill",
    color: "#4ade80",
    defaultVisible: false,
    group: "Verde urbano",
    description: "Espacios verdes urbanos (EspVerde.shp + EspVerde.dbf)",
  },
  {
    id: "arbol",
    label: "Arbolado urbano",
    source: "arbol",
    file: "arbol.geojson",
    type: "fill",
    color: "#22c55e",
    defaultVisible: false,
    group: "Verde urbano",
    description: "Inventario de árboles urbanos (copas) — arbol.shp (relevamiento 2009-2010)",
    lazy: true,
  },
  {
    id: "arbolado_detectado",
    label: "Arbolado detectado (IA)",
    source: "arbolado_detectado",
    file: "arbolado_detectado.geojson",
    type: "circle",
    color: "#4ade80",
    defaultVisible: false,
    group: "Verde urbano",
    description: "Árboles detectados automáticamente sobre el mapa de alturas de copa de Meta y WRI (v2, 1 m; imágenes satelitales 2017–2019). Círculo = diámetro de copa; color = altura; borde punteado = copa estimada dentro de arboleda continua. Sin verificación de campo.",
    lazy: true,
  },
  {
    id: "servpaso",
    label: "Servidumbre de Paso",
    source: "servpaso",
    file: "ServPaso.geojson",
    type: "fill",
    color: "#fb923c",
    defaultVisible: false,
    group: "Catastro",
    description: "Servidumbres de paso (ServPaso_1776196567877.shp)",
    lazy: true,
  },
  {
    id: "zonas",
    label: "Zonificación (Ord. 130/22)",
    source: "zonas",
    file: "zonas.geojson",
    type: "fill",
    color: "#ff5522",
    defaultVisible: false,
    group: "Zonificación",
    description: "Zonas urbanas según Ordenanza 130/22",
    labelZoom: 14,
  },
  {
    id: "zona_actividades",
    label: "Zona 1 de actividades económicas (Art. 225)",
    source: "zona_actividades",
    file: "zona_actividades_z1.geojson",
    type: "fill",
    color: "#a855f7",
    defaultVisible: false,
    group: "Zonificación",
    description: "Parcelas en Zona 1 de la tasa a las actividades (Código Tributario, parte impositiva dic. 2026). El resto de la ciudad es Zona 2.",
  },
  {
    id: "categorias_tgi",
    label: "Categorías de la Tasa General Inmobiliaria (Art. 219)",
    source: "categorias_tgi",
    file: "categorias_tgi.geojson",
    type: "fill",
    color: "#dc2626",
    defaultVisible: false,
    group: "Zonificación",
    description: "A: cordón y pavimento · B: cordón · C: resto urbano · D: productivo y periurbano. Estimadas desde los planos de cordón cuneta y pavimento.",
    legend: [
      { color: "#dc2626", label: "A" }, { color: "#f59e0b", label: "B" },
      { color: "#3b82f6", label: "C" }, { color: "#94a3b8", label: "D" },
    ],
  },
  {
    id: "zonas_arbolado",
    label: "Sectores de arbolado (Ord. 54/2017)",
    source: "zonas_arbolado",
    file: "zonas_arbolado.geojson",
    type: "fill",
    color: "#22c55e",
    defaultVisible: false,
    group: "Verde urbano",
    description: "Sectores del plano de arbolado con las especies permitidas o sugeridas en cada uno",
    labelZoom: 14,
  },
  // ── POIs OpenStreetMap ─────────────────────────────────────────────────────
  {
    id: "osm_culto",
    label: "Lugares de culto",
    source: "osm_culto",
    file: "osm/osm_culto.geojson",
    type: "circle",
    color: "#a855f7",
    defaultVisible: false,
    group: "POIs",
    description: "Iglesias, templos y lugares de culto (OpenStreetMap / ODbL)",
    labelZoom: 16,
  },
  {
    id: "osm_turismo",
    label: "Atractivos turísticos",
    source: "osm_turismo",
    file: "osm/osm_turismo.geojson",
    type: "circle",
    color: "#f59e0b",
    defaultVisible: false,
    group: "POIs",
    description: "Museos, miradores, obras de arte, galerías, información turística (OSM / ODbL)",
    labelZoom: 16,
  },
  {
    id: "osm_gobierno",
    label: "Edificios públicos y gobierno",
    source: "osm_gobierno",
    file: "osm/osm_gobierno.geojson",
    type: "circle",
    color: "#3b82f6",
    defaultVisible: false,
    group: "POIs",
    description: "Municipalidad, juzgados, policía, bomberos, correo, oficinas públicas (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_educacion",
    label: "Educación",
    source: "osm_educacion",
    file: "osm/osm_educacion.geojson",
    type: "circle",
    color: "#0ea5e9",
    defaultVisible: false,
    group: "POIs",
    description: "Escuelas, universidades, colegios, jardines, bibliotecas (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_salud",
    label: "Salud",
    source: "osm_salud",
    file: "osm/osm_salud.geojson",
    type: "circle",
    color: "#ef4444",
    defaultVisible: false,
    group: "POIs",
    description: "Hospitales, clínicas, farmacias, consultorios (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_patrimonio",
    label: "Patrimonio e historia",
    source: "osm_patrimonio",
    file: "osm/osm_patrimonio.geojson",
    type: "circle",
    color: "#d97706",
    defaultVisible: false,
    group: "POIs",
    description: "Sitios históricos, monumentos, patrimonio cultural (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_cultura",
    label: "Cultura",
    source: "osm_cultura",
    file: "osm/osm_cultura.geojson",
    type: "circle",
    color: "#ec4899",
    defaultVisible: false,
    group: "POIs",
    description: "Teatros, cines, centros culturales, centros comunitarios (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_deporte",
    label: "Deporte y esparcimiento",
    source: "osm_deporte",
    file: "osm/osm_deporte.geojson",
    type: "circle",
    color: "#22c55e",
    defaultVisible: false,
    group: "POIs",
    description: "Polideportivos, estadios, canchas, piletas, parques (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_alojamiento",
    label: "Alojamiento",
    source: "osm_alojamiento",
    file: "osm/osm_alojamiento.geojson",
    type: "circle",
    color: "#8b5cf6",
    defaultVisible: false,
    group: "POIs",
    description: "Hoteles, hostels, hosterías, cabañas, campings (OSM / ODbL)",
    labelZoom: 15,
  },
  {
    id: "osm_gastronomia",
    label: "Gastronomía",
    source: "osm_gastronomia",
    file: "osm/osm_gastronomia.geojson",
    type: "circle",
    color: "#f97316",
    defaultVisible: false,
    group: "POIs",
    description: "Restaurantes, cafés, bares, comida rápida (OSM / ODbL)",
    labelZoom: 16,
  },
];

export const LAYER_GROUPS = ["Catastro", "Infraestructura", "Topografía", "Edificios", "Verde urbano", "Zonificación", "POIs"];

// ─── External / remote layers (TMS / WMS) ────────────────────────────────────

export interface ExternalLayerDef {
  id: string;
  label: string;
  description: string;
  /** "tms" = L.tileLayer, "wms" = L.tileLayer.wms */
  type: "tms" | "wms";
  url: string;
  /** WMS: comma-separated layer names */
  wmsLayers?: string;
  wmsFormat?: string;
  wmsTransparent?: boolean;
  attribution: string;
  color: string;
  opacity?: number;
  maxZoom?: number;
  subdomains?: string;
  group: string;
  /** Color swatches shown inline in LayersPanel when the layer is active */
  legend?: Array<{ color: string; label: string }>;
  /**
   * SLD enviado como SLD_BODY en GetMap (GeoServer) para dibujar la capa con
   * el color de su leyenda. Sin esto se usa el estilo del servidor, que en
   * varias capas IDEER es gris oscuro y no se ve sobre el mapa base oscuro.
   */
  sld?: string;
  /** True for WMS layers that support GetFeatureInfo queries on map click */
  supportsGetFeatureInfo?: boolean;
  /** Last known health status from the periodic health check */
  healthStatus?: "unknown" | "ok" | "degraded" | "down";
}

export const EXTERNAL_LAYER_GROUPS = [
  "Imágenes base",
  "Referencia cartográfica",
  "Ambiente y territorio",
  "Riesgo e incendios",
  "Clima e hidrología",
  "Registros IDE Entre Ríos",
  "Infraestructura y redes — IDE Entre Ríos",
  "Censo y hábitat — IDE Entre Ríos",
];


// ── IDE Entre Ríos (IDEER) — infraestructura, redes, censo ──────────────────
// GeoServer provincial: https://geoservicios.entrerios.gov.ar/geoserver/ows
// Las capas son provinciales; se recomienda verlas con zoom sobre el ejido.
const IDEER_OWS = "https://geoservicios.entrerios.gov.ar/geoserver/ows";
const IDEER_ATTR = '&copy; <a href="https://geoservicios.entrerios.gov.ar" target="_blank">IDE Entre Ríos</a>';

type SldKind = "line" | "point" | "polygon";

const SLD_HEAD = '<StyledLayerDescriptor version="1.0.0" xmlns="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc">';

function css(name: string, value: string | number): string {
  return `<CssParameter name="${name}">${value}</CssParameter>`;
}

/** SLD de un solo símbolo (línea, punto o polígono) con halo oscuro para contraste. */
export function buildSimpleSld(layerName: string, kind: SldKind, color: string, opts: { width?: number; size?: number; fillOpacity?: number; dash?: string; label?: string } = {}): string {
  const width = opts.width ?? 2;
  let symbolizers = "";
  if (kind === "line") {
    symbolizers =
      `<LineSymbolizer><Stroke>${css("stroke", "#111827")}${css("stroke-width", width + 2)}${css("stroke-opacity", 0.55)}</Stroke></LineSymbolizer>` +
      `<LineSymbolizer><Stroke>${css("stroke", color)}${css("stroke-width", width)}${opts.dash ? css("stroke-dasharray", opts.dash) : ""}</Stroke></LineSymbolizer>`;
  } else if (kind === "point") {
    symbolizers =
      `<PointSymbolizer><Graphic><Mark><WellKnownName>circle</WellKnownName><Fill>${css("fill", color)}</Fill>` +
      `<Stroke>${css("stroke", "#111827")}${css("stroke-width", 1.2)}</Stroke></Mark><Size>${opts.size ?? 9}</Size></Graphic></PointSymbolizer>`;
  } else {
    symbolizers =
      `<PolygonSymbolizer><Fill>${css("fill", color)}${css("fill-opacity", opts.fillOpacity ?? 0.25)}</Fill>` +
      `<Stroke>${css("stroke", color)}${css("stroke-width", width)}${opts.dash ? css("stroke-dasharray", opts.dash) : ""}</Stroke></PolygonSymbolizer>`;
  }
  const label = opts.label
    ? `<TextSymbolizer><Label><ogc:PropertyName>${opts.label}</ogc:PropertyName></Label>` +
      `<Font>${css("font-family", "SansSerif")}${css("font-size", 10)}</Font>` +
      `<Halo><Radius>1.5</Radius><Fill>${css("fill", "#111827")}</Fill></Halo><Fill>${css("fill", color)}</Fill></TextSymbolizer>`
    : "";
  return `${SLD_HEAD}<NamedLayer><Name>${layerName}</Name><UserStyle><FeatureTypeStyle><Rule>${symbolizers}${label}</Rule></FeatureTypeStyle></UserStyle></NamedLayer></StyledLayerDescriptor>`;
}

function ideerLayer(
  id: string,
  layer: string,
  label: string,
  description: string,
  group: string,
  color: string,
  legendLabel: string,
  opacity = 0.85,
  style?: { kind: SldKind; width?: number; size?: number; fillOpacity?: number; dash?: string; label?: string } | null,
  legend?: Array<{ color: string; label: string }>,
): ExternalLayerDef {
  return {
    sld: style ? buildSimpleSld(`geonode:${layer}`, style.kind, color, style) : undefined,
    id,
    label,
    description,
    type: "wms",
    url: IDEER_OWS,
    wmsLayers: `geonode:${layer}`,
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: IDEER_ATTR,
    color,
    opacity,
    group,
    supportsGetFeatureInfo: true,
    legend: legend ?? [{ color, label: legendLabel }],
  };
}

const G_INFRA = "Infraestructura y redes — IDE Entre Ríos";
const G_CENSO = "Censo y hábitat — IDE Entre Ríos";

const IDEER_INFRA_LAYERS: ExternalLayerDef[] = [
  ideerLayer("ext_ideer_media_tension", "entreriosmediatensionlineas", "IDEER — Líneas de media tensión", "Red eléctrica de media tensión de Entre Ríos", G_INFRA, "#facc15", "Línea MT", 0.95, { kind: "line", width: 2.5 }),
  ideerLayer("ext_ideer_calles", "vias_de_circulacion_30", "IDEER — Ejes de calle", "Vías de circulación (objeto IDERA 030202)", G_INFRA, "#e5e7eb", "Eje de calle", 0.85, { kind: "line", width: 1.2 }),
  // La capa "red_vial" no existe en el GeoServer (daba error); la publicada es "er_red_vial",
  // con estilo temático propio por jerarquía, que se respeta.
  ideerLayer("ext_ideer_red_vial", "er_red_vial", "IDEER — Red vial", "Red vial provincial por jerarquía (objeto IDERA 030201)", G_INFRA, "#e29024", "Red vial", 0.9, null, [
    { color: "#e29024", label: "Primaria" },
    { color: "#8d5a99", label: "Secundaria" },
    { color: "#8d5a99", label: "Terciaria (línea fina)" },
  ]),
  ideerLayer("ext_ideer_alcantarillas", "alcantarillas", "IDEER — Alcantarillas", "Alcantarillas relevadas (DPV Entre Ríos)", G_INFRA, "#0ea5e9", "Alcantarilla", 0.9, { kind: "point", size: 8 }),
  ideerLayer("ext_ideer_puentes", "puentes", "IDEER — Puentes", "Puentes de la red vial", G_INFRA, "#a855f7", "Puente", 0.9, { kind: "point", size: 10 }),
  ideerLayer("ext_ideer_obras_viales", "obras_construcciones_viales", "IDEER — Obras viales", "Obras y construcciones viales", G_INFRA, "#ef4444", "Obra vial", 0.9, { kind: "line", width: 2.5 }),
  ideerLayer("ext_ideer_red_hidro", "red_hidro_2026", "IDEER — Red hidrográfica 2026", "Cursos de agua — red hidrográfica provincial", G_INFRA, "#3b82f6", "Curso de agua", 0.9, { kind: "line", width: 1.8 }),
  ideerLayer("ext_ideer_curvas_nivel", "curvas_nivel", "IDEER — Curvas de nivel", "Curvas de nivel (objeto IDERA 050101)", G_INFRA, "#f59e0b", "Curva de nivel", 0.75, { kind: "line", width: 1 }),
  ideerLayer("ext_ideer_pluviometros", "pluviometroser", "IDEER — Pluviómetros", "Red de pluviómetros de Entre Ríos", G_INFRA, "#06b6d4", "Pluviómetro", 0.95, { kind: "point", size: 10 }),
];

const IDEER_CENSO_LAYERS: ExternalLayerDef[] = [
  ideerLayer("ext_ideer_radios_nbi", "radios_censales_nbi", "IDEER — Radios censales NBI", "Radios censales con indicador de NBI", G_CENSO, "#f43f5e", "Radio censal (NBI)", 0.85, { kind: "polygon", width: 1.5, fillOpacity: 0, dash: "6 4", label: "cod_indec" }),
  ideerLayer("ext_ideer_renabap", "renabap_er_dic_2024", "IDEER — Barrios populares RENABAP (dic. 2024)", "Registro Nacional de Barrios Populares — Entre Ríos", G_CENSO, "#fb923c", "Barrio popular", 0.85, { kind: "polygon", width: 1.8, fillOpacity: 0.3 }),
  // Estilo temático del servidor (íconos por tipo de equipamiento): se respeta.
  ideerLayer("ext_ideer_hitos", "hitos_escuelas_policias_varios", "IDEER — Escuelas, policía y otros hitos", "Equipamiento: escuelas, comisarías y hitos varios", G_CENSO, "#22c55e", "Equipamiento", 0.95, null, [
    { color: "#4A90E2", label: "Policía / Escuela" },
    { color: "#417505", label: "Hospital" },
    { color: "#8B572A", label: "Cementerio" },
    { color: "#F8E71C", label: "Iglesia" },
    { color: "#B8E986", label: "Plaza" },
    { color: "#9ca3af", label: "Terminal / Otro (ícono)" },
  ]),
];

export const EXTERNAL_LAYERS: ExternalLayerDef[] = [
  // ── Imágenes base ──────────────────────────────────────────────────────
  {
    id: "ext_ign_satelital",
    label: "IGN — Argenmap (mapa base)",
    description: "Mapa base oficial de Argentina (IGN/Argenmap). Nota: no es imagen satelital.",
    type: "tms",
    url: "https://wms.ign.gob.ar/geoserver/gwc/service/tms/1.0.0/capabaseargenmap@EPSG%3A3857@png/{z}/{-y}/{x}.png",
    attribution: '&copy; <a href="https://www.ign.gob.ar" target="_blank">IGN Argentina</a>',
    color: "#22d3ee",
    opacity: 0.9,
    maxZoom: 20,
    group: "Imágenes base",
    // Imágenes aéreas — sin leyenda discreta
  },
  {
    id: "ext_esri_satelital",
    label: "Esri — World Imagery",
    description: "Imágenes satelitales globales de alta resolución (Esri/DigitalGlobe)",
    type: "tms",
    url: "https://server.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: '&copy; <a href="https://www.esri.com" target="_blank">Esri</a>, DigitalGlobe',
    color: "#84cc16",
    opacity: 0.9,
    maxZoom: 19,
    group: "Imágenes base",
  },
  {
    id: "ext_opentopomap",
    label: "OpenTopoMap — Relieve",
    description: "Mapa topográfico con relieve hillshade basado en datos SRTM",
    type: "tms",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://opentopomap.org" target="_blank">OpenTopoMap</a>, SRTM',
    color: "#a8a29e",
    opacity: 0.85,
    maxZoom: 17,
    subdomains: "abc",
    group: "Imágenes base",
    legend: [
      { color: "#7EB87E", label: "Cotas bajas" },
      { color: "#C8B880", label: "Cotas medias" },
      { color: "#A0805A", label: "Cotas altas" },
      { color: "#E8E8E8", label: "Curvas de nivel" },
    ],
  },
  // ── Referencia cartográfica ────────────────────────────────────────────
  {
    id: "ext_ign_topo",
    label: "IGN — Mapa topográfico (Argenmap)",
    description: "Mapa base topográfico del IGN (Argenmap). La capa WMS anterior \"capabasewms\" ya no existe en el servidor del IGN.",
    type: "tms",
    url: "https://wms.ign.gob.ar/geoserver/gwc/service/tms/1.0.0/mapabase_topo@EPSG%3A3857@png/{z}/{x}/{-y}.png",
    attribution: '&copy; <a href="https://www.ign.gob.ar" target="_blank">IGN Argentina</a>',
    color: "#60a5fa",
    opacity: 0.9,
    maxZoom: 18,
    group: "Referencia cartográfica",
    // Mapa base: sin leyenda discreta
  },
  // ── Ambiente y territorio ──────────────────────────────────────────────
  {
    id: "ext_inta_suelos",
    label: "INTA — Carta de suelos",
    description: "Mapa de suelos de Entre Ríos — GeoINTA INTA",
    type: "wms",
    url: "https://geointa.inta.gob.ar/geoserver/ows",
    wmsLayers: "geointa:ig_suelos",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://geointa.inta.gov.ar" target="_blank">INTA GeoINTA</a>',
    color: "#ca8a04",
    opacity: 0.75,
    group: "Ambiente y territorio",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#8B4513", label: "Molisoles (alta fertilidad)" },
      { color: "#D2B48C", label: "Entisoles (poco desarrollados)" },
      { color: "#808000", label: "Vertisoles (arcillosos)" },
      { color: "#4682B4", label: "Áreas inundables" },
    ],
    // 15/12/2026: el servidor (INTA) no respondió a GetMap/GetCapabilities.
    healthStatus: "down",
  },
  {
    id: "ext_segemar_geo",
    label: "SEGEMAR — Mapa geológico",
    description: "Carta geológica 1:250.000 de Entre Ríos (SEGEMAR)",
    type: "wms",
    url: "https://repositorio.segemar.gov.ar/geoserver/ows",
    wmsLayers: "mapa_geologico_500",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://www.segemar.gov.ar" target="_blank">SEGEMAR</a>',
    color: "#f97316",
    opacity: 0.75,
    group: "Ambiente y territorio",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#FF6600", label: "Era Cenozoica" },
      { color: "#FFCC00", label: "Era Mesozoica" },
      { color: "#CC99FF", label: "Era Paleozoica" },
      { color: "#FF3333", label: "Rocas ígneas" },
      { color: "#99CCFF", label: "Depósitos cuaternarios" },
    ],
    // 15/12/2026: el servidor (SEGEMAR) no respondió a GetMap/GetCapabilities.
    healthStatus: "down",
  },
  {
    id: "ext_apn_anp",
    label: "APN — Áreas naturales protegidas",
    description: "Áreas naturales protegidas nacionales (Administración Parques Nacionales)",
    type: "wms",
    url: "https://sig.ambiente.gob.ar/geoserver/ows",
    wmsLayers: "anp_areas_protegidas",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://www.parquesnacionales.gob.ar" target="_blank">APN Argentina</a>',
    color: "#16a34a",
    opacity: 0.75,
    group: "Ambiente y territorio",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#1a7a1a", label: "Parque Nacional" },
      { color: "#4db34d", label: "Reserva Nacional" },
      { color: "#80cc80", label: "Monumento Natural" },
      { color: "#b3e6b3", label: "Reserva Natural Estricta" },
    ],
    // 15/12/2026: el servidor (Ambiente) no respondió a GetMap/GetCapabilities.
    healthStatus: "down",
  },
  // ── Riesgo e incendios ────────────────────────────────────────────────
  {
    id: "ext_conae_focos_viirs",
    label: "CONAE — Focos de calor VIIRS",
    description: "Detección de focos de calor por sensor VIIRS (CONAE GeoServicios)",
    type: "wms",
    url: "https://geoservicios.conae.gov.ar/geoserver/GeoServiciosCONAE/wms",
    wmsLayers: "FocosDeCalorVIIRS",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://catalogos.conae.gov.ar" target="_blank">CONAE</a>',
    color: "#f97316",
    opacity: 0.8,
    group: "Riesgo e incendios",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#f97316", label: "Foco de calor VIIRS" },
    ],
  },
  {
    id: "ext_conae_focos_modis",
    label: "CONAE — Focos de calor MODIS",
    description: "Detección de focos de calor por sensor MODIS (CONAE GeoServicios)",
    type: "wms",
    url: "https://geoservicios.conae.gov.ar/geoserver/GeoServiciosCONAE/wms",
    wmsLayers: "FocosDeCalor",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://catalogos.conae.gov.ar" target="_blank">CONAE</a>',
    color: "#ef4444",
    opacity: 0.8,
    group: "Riesgo e incendios",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#ef4444", label: "Foco de calor MODIS" },
    ],
  },
  // ── Clima e hidrología ────────────────────────────────────────────────
  {
    id: "ext_conae_humedad_smap",
    label: "CONAE — Humedad de suelo SMAP",
    description: "Humedad de suelo SMAP (pasada ascendente) publicada por CONAE",
    type: "wms",
    url: "https://geoservicios2.conae.gov.ar/geoserver/HumedadDeSuelos/wms",
    wmsLayers: "SMAP_Pasada_Ascendente",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://catalogos.conae.gov.ar" target="_blank">CONAE</a>',
    color: "#38bdf8",
    opacity: 0.75,
    group: "Clima e hidrología",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#1d4ed8", label: "Humedad baja" },
      { color: "#38bdf8", label: "Humedad media" },
      { color: "#86efac", label: "Humedad alta" },
    ],
  },
  {
    id: "ext_conae_combustible_l89",
    label: "CONAE — Combustible L89",
    description: "Disponibilidad de combustible derivada de Landsat 8/9 (SIAR-TIV)",
    type: "wms",
    url: "https://geoservicios.conae.gov.ar/geoserver/AlertaTemprana/wms",
    wmsLayers: "INC_SIARTIVGEOL89_DC_1",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://catalogos.conae.gov.ar" target="_blank">CONAE</a>',
    color: "#a855f7",
    opacity: 0.75,
    group: "Riesgo e incendios",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#14532d", label: "Combustible bajo" },
      { color: "#eab308", label: "Combustible medio" },
      { color: "#b91c1c", label: "Combustible alto" },
    ],
  },
  // ── Clima e hidrología ────────────────────────────────────────────────
  {
    id: "ext_nasa_precip",
    label: "NASA GPM — Precipitación",
    description: "Tasa de precipitación global estimada por satélite (GPM/IMERG, NASA GIBS). Resolución 1 km, dato reciente disponible.",
    type: "tms",
    // {date} es reemplazado dinámicamente en MapViewer con la fecha de hace 3 días
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/{date}/1km/{z}/{y}/{x}.png",
    attribution: '&copy; <a href="https://gpm.nasa.gov" target="_blank">NASA GPM</a> vía GIBS/Earthdata',
    color: "#38bdf8",
    opacity: 0.75,
    maxZoom: 7,
    group: "Clima e hidrología",
    legend: [
      { color: "transparent", label: "Sin precipitación" },
      { color: "#aadaff", label: "< 1 mm/hr" },
      { color: "#48b0e0", label: "1–5 mm/hr" },
      { color: "#48c848", label: "5–20 mm/hr" },
      { color: "#ffcc00", label: "20–50 mm/hr" },
      { color: "#ff3300", label: "> 50 mm/hr" },
    ],
  },
  {
    id: "ext_esa_landcover",
    label: "ESA WorldCover — Cobertura del suelo",
    description: "Cobertura global del suelo 2021 a 10 m de resolución (ESA WorldCover via Terrascope). Incluye bosque, pastizal, agua, urbano, etc.",
    type: "wms",
    url: "https://services.terrascope.be/wms/v2",
    wmsLayers: "WORLDCOVER_2021_MAP",
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://esa-worldcover.org" target="_blank">ESA WorldCover</a>',
    color: "#4ade80",
    opacity: 0.75,
    group: "Ambiente y territorio",
    supportsGetFeatureInfo: true,
    legend: [
      { color: "#006400", label: "Árboles" },
      { color: "#FFBB22", label: "Matorral" },
      { color: "#FFFF4C", label: "Pastizal" },
      { color: "#F096FF", label: "Cultivos" },
      { color: "#FA0000", label: "Área urbana" },
      { color: "#B4B4B4", label: "Suelo desnudo" },
      { color: "#0064C8", label: "Agua permanente" },
      { color: "#0096A0", label: "Humedal herbáceo" },
      { color: "#F0F0F0", label: "Nieve / hielo" },
    ],
    // 15/12/2026: el servidor (Terrascope) no respondió a GetMap/GetCapabilities.
    healthStatus: "down",
  },
  {
    id: "ext_jrc_surface_water",
    label: "JRC/Copernicus — Agua superficial",
    description: "Ocurrencia histórica de agua superficial (JRC Global Surface Water, 1984-2021). Muestra áreas con agua permanente o estacional — útil para riesgo de inundación.",
    type: "tms",
    url: "https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://global-surface-water.appspot.com" target="_blank">JRC / Copernicus</a>',
    color: "#0ea5e9",
    opacity: 0.8,
    maxZoom: 13,
    group: "Clima e hidrología",
    legend: [
      { color: "#d1edf9", label: "Agua estacional (< 25%)" },
      { color: "#7ec8e3", label: "Agua frecuente (25–75%)" },
      { color: "#0064c8", label: "Agua permanente (> 75%)" },
      { color: "#002070", label: "Agua permanente 100%" },
    ],
  },
  // ── Registros IDE Entre Ríos (mapa 343) ──────────────────────────────
  {
    id: "ext_ideer_corufa_registro",
    label: "IDEER/CORUFA — Registro de CORUFA",
    description: "Registros obrantes en la Dirección CORUFA (IDE Entre Ríos · mapa 343)",
    type: "wms",
    url: "https://geoservicios.entrerios.gov.ar/geoserver/ows",
    wmsLayers: "geonode:registro_de_corufa",
    sld: buildSimpleSld("geonode:registro_de_corufa", "point", "#38bdf8", { size: 9 }),
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://geoservicios.entrerios.gov.ar" target="_blank">IDE Entre Ríos</a> · CORUFA',
    color: "#38bdf8",
    opacity: 0.75,
    group: "Registros IDE Entre Ríos",
    supportsGetFeatureInfo: true,
    legend: [{ color: "#38bdf8", label: "Registro CORUFA" }],
  },
  {
    id: "ext_ideer_perforistas_registro",
    label: "IDEER/CORUFA — Registro de perforistas",
    description: "Registro de perforistas en Entre Ríos (IDE Entre Ríos · mapa 343)",
    type: "wms",
    url: "https://geoservicios.entrerios.gov.ar/geoserver/ows",
    wmsLayers: "geonode:registro_de_perforistas",
    sld: buildSimpleSld("geonode:registro_de_perforistas", "point", "#f97316", { size: 9 }),
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://geoservicios.entrerios.gov.ar" target="_blank">IDE Entre Ríos</a> · CORUFA',
    color: "#f97316",
    opacity: 0.75,
    group: "Registros IDE Entre Ríos",
    supportsGetFeatureInfo: true,
    legend: [{ color: "#f97316", label: "Registro de perforistas" }],
  },
  {
    id: "ext_ideer_laboratorios_registro",
    label: "IDEER/CORUFA — Registro de laboratorios",
    description: "Registro de laboratorios vinculados al recurso hídrico (IDE Entre Ríos · mapa 343)",
    type: "wms",
    url: "https://geoservicios.entrerios.gov.ar/geoserver/ows",
    wmsLayers: "geonode:registro_de_laboratorios",
    sld: buildSimpleSld("geonode:registro_de_laboratorios", "point", "#ef4444", { size: 9 }),
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://geoservicios.entrerios.gov.ar" target="_blank">IDE Entre Ríos</a> · CORUFA',
    color: "#ef4444",
    opacity: 0.75,
    group: "Registros IDE Entre Ríos",
    supportsGetFeatureInfo: true,
    legend: [{ color: "#ef4444", label: "Registro de laboratorios" }],
  },
  {
    id: "ext_ideer_perforaciones_cfi",
    label: "IDEER/CFI — Perforaciones relevadas",
    description: "Perforaciones relevadas por consultoría CFI (IDE Entre Ríos · mapa 343)",
    type: "wms",
    url: "https://geoservicios.entrerios.gov.ar/geoserver/ows",
    wmsLayers: "geonode:cfi___santi___bianchi",
    sld: buildSimpleSld("geonode:cfi___santi___bianchi", "point", "#22c55e", { size: 9 }),
    wmsFormat: "image/png",
    wmsTransparent: true,
    attribution: '&copy; <a href="https://geoservicios.entrerios.gov.ar" target="_blank">IDE Entre Ríos</a> · CFI',
    color: "#22c55e",
    opacity: 0.75,
    group: "Registros IDE Entre Ríos",
    supportsGetFeatureInfo: true,
    legend: [{ color: "#22c55e", label: "Perforaciones relevadas" }],
  },
  ...IDEER_INFRA_LAYERS,
  ...IDEER_CENSO_LAYERS,
];
