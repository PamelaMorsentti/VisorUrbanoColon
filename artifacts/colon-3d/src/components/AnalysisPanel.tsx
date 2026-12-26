import { useState, useCallback } from "react";
import { X, BarChart2, PieChart, TrendingUp, Map, FileSpreadsheet, ChevronRight, Loader2, Download, Compass, Trees, Droplets, Waves } from "lucide-react";
import { VERDE_LEGEND, type VerdeStats } from "@/lib/verdeCambio";
import { CRECIDA_LEGEND, NIVEL_MIN, NIVEL_MAX, type CrecidaStats } from "@/lib/crecida";
import { NIVEL_ALERTA, NIVEL_EVACUACION, NIVEL_RECORD, NIVEL_2009, NIVEL_2024, cotaIgn, type LecturaRio, type PuntoHistorico } from "@/lib/rioUruguay";
import { IMPERM_LEGEND, type ImpermStats, type ImpermResumen } from "@/lib/impermeabilizacion";
import { EXPLORE_INDICATORS, CANOPY_LEGEND, type ExploreIndicator, type LegendItem } from "@/lib/parcelInsights";

interface AnalysisPanelProps {
  onClose: () => void;
  onActivateDensidad: () => void;
  densidadActive: boolean;
  onToggleObrasHeatmap: () => void;
  obrasHeatmapActive: boolean;
  obrasHeatmapMetric: "count" | "m2";
  onSetObrasHeatmapMetric: (metric: "count" | "m2") => void;
  obrasHeatStats: { barriosConObras: number; maxCount: number; maxM2: number } | null;
  obrasHeatBarrioData: Array<{ barrio: string; count: number; m2: number }>;
  obrasYearOptions: number[];
  selectedObrasYears: number[];
  obrasYearPreset: "all" | "current" | "last3" | "last5" | "custom";
  onSelectObrasPreset: (preset: "all" | "current" | "last3" | "last5") => void;
  onToggleObrasYear: (year: number) => void;
  onSelectAllObrasYears: () => void;
  canRunAnalysis: boolean;
  basePath: string;
  exploreIndicator?: ExploreIndicator | null;
  onSetExploreIndicator?: (indicator: ExploreIndicator | null) => void;
  exploreLegend?: { legend: LegendItem[]; note?: string; loading: boolean } | null;
  canopyActive?: boolean;
  onToggleCanopy?: () => void;
  canopyStats?: { copas: number; totalCopasM2: number; celdas: number; loading: boolean } | null;
  verdeActive?: boolean;
  onToggleVerde?: () => void;
  verdeStats?: VerdeStats | null;
  impermActive?: boolean;
  onToggleImperm?: () => void;
  impermStats?: ImpermStats | null;
  crecidaActive?: boolean;
  onToggleCrecida?: () => void;
  crecidaNivel?: number | null;
  onCrecidaNivel?: (n: number) => void;
  crecidaLectura?: LecturaRio | null;
  crecidaHistorico?: PuntoHistorico[];
  crecidaStats?: CrecidaStats | null;
}

type AnalysisType = "densidad" | "obrasHeat" | "zonas" | "superficie" | "pendiente" | null;

// ─── Types ────────────────────────────────────────────────────────────────────

interface ZonaStats {
  zona: string;
  count: number;
  area: number;
}

interface SurpStats {
  totalParcelas: number;
  totalEdif: number;
  totalArea: number;
  avgAreaParcela: number;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AnalysisPanel({
  onClose,
  onActivateDensidad,
  densidadActive,
  onToggleObrasHeatmap,
  obrasHeatmapActive,
  obrasHeatmapMetric,
  onSetObrasHeatmapMetric,
  obrasHeatStats,
  obrasHeatBarrioData,
  obrasYearOptions,
  selectedObrasYears,
  obrasYearPreset,
  onSelectObrasPreset,
  onToggleObrasYear,
  onSelectAllObrasYears,
  canRunAnalysis,
  basePath,
  exploreIndicator = null,
  onSetExploreIndicator,
  exploreLegend = null,
  canopyActive = false,
  onToggleCanopy,
  canopyStats = null,
  verdeActive = false,
  onToggleVerde,
  verdeStats = null,
  impermActive = false,
  onToggleImperm,
  impermStats = null,
  crecidaActive = false,
  onToggleCrecida,
  crecidaNivel = null,
  onCrecidaNivel,
  crecidaLectura,
  crecidaHistorico = [],
  crecidaStats = null,
}: AnalysisPanelProps) {
  const [active, setActive] = useState<AnalysisType>(null);
  const [loading, setLoading] = useState(false);
  const [zonaStats, setZonaStats] = useState<ZonaStats[] | null>(null);
  const [surpStats, setSurpStats] = useState<SurpStats | null>(null);

  const runZonaAnalysis = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${basePath}/data/zonas.geojson`);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = await r.json() as { features: Array<{ properties: Record<string, any>; geometry: any }> };
      const counts: Record<string, { count: number; area: number }> = {};
      for (const f of data.features) {
        const zona = f.properties?.ZONA || "Sin zona";
        if (!counts[zona]) counts[zona] = { count: 0, area: 0 };
        counts[zona].count++;
        // zonas.geojson trae los límites como LineString cerradas (no Polygon):
        // antes se tomaba coordinates[0] como anillo y daba "NaN ha".
        const g = f.geometry;
        const rings: number[][][] = !g ? [] :
          g.type === "Polygon" ? [g.coordinates[0]] :
          g.type === "MultiPolygon" ? g.coordinates.map((p: number[][][]) => p[0]) :
          g.type === "LineString" ? [g.coordinates] :
          g.type === "MultiLineString" ? g.coordinates : [];
        for (const ring of rings) {
          if (!Array.isArray(ring) || ring.length < 3) continue;
          const lat0 = ring.reduce((acc: number, c: number[]) => acc + c[1], 0) / ring.length;
          const mLat = 111320, mLng = 111320 * Math.cos(lat0 * Math.PI / 180);
          let area = 0;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            area += (ring[j][0] * mLng) * (ring[i][1] * mLat) - (ring[i][0] * mLng) * (ring[j][1] * mLat);
          }
          const a = Math.abs(area / 2);
          if (Number.isFinite(a)) counts[zona].area += a;
        }
      }
      const stats: ZonaStats[] = Object.entries(counts)
        .map(([zona, { count, area }]) => ({ zona, count, area }))
        .sort((a, b) => b.area - a.area);
      setZonaStats(stats);
    } catch { setZonaStats([]); }
    setLoading(false);
  }, [basePath]);

  const runSurpAnalysis = useCallback(async () => {
    setLoading(true);
    try {
      const [parcelaRes, edifRes] = await Promise.all([
        fetch(`${basePath}/data/Parcela.geojson`),
        fetch(`${basePath}/data/Edif.geojson`),
      ]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const parcelData = await parcelaRes.json() as { features: Array<{ properties: any }> };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const edifData = await edifRes.json() as { features: Array<{ properties: any }> };

      const areas = parcelData.features.map(f => Number(f.properties?.AREA) || 0).filter(a => a > 0);
      const edifAreas = edifData.features.map(f => Number(f.properties?.AREA) || 0);

      setSurpStats({
        totalParcelas: parcelData.features.length,
        totalEdif: edifData.features.length,
        totalArea: edifAreas.reduce((a, b) => a + b, 0),
        avgAreaParcela: areas.length ? areas.reduce((a, b) => a + b, 0) / areas.length : 0,
      });
    } catch { setSurpStats(null); }
    setLoading(false);
  }, [basePath]);

  const handleActivate = (type: AnalysisType) => {
    if (type === active) { setActive(null); return; }
    setActive(type);
    setZonaStats(null);
    setSurpStats(null);
    if (type === "zonas") runZonaAnalysis();
    if (type === "superficie") runSurpAnalysis();
  };

  const fmtArea = (m2: number) => m2 < 10000 ? `${m2.toFixed(0)} m²` : `${(m2 / 10000).toFixed(1)} ha`;

  return (
    <div className="fixed inset-y-0 right-0 z-[1400] flex flex-col w-80 border-l border-border shadow-2xl"
      style={{ background: "hsl(220 16% 11%)", top: "52px" }}>

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2">
          <BarChart2 size={14} className="text-purple-400" />
          <div>
            <div className="text-sm font-bold text-foreground">Análisis Urbano</div>
            <div className="text-[10px] text-muted-foreground">Estadísticas y mapas temáticos</div>
          </div>
        </div>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">

        {/* Explorar parcelas por indicador (al estilo de Ciudad 3D) */}
        {onSetExploreIndicator && (
          <AnalysisCard
            icon={<Compass size={14} className="text-amber-300" />}
            title="Explorar Parcelas"
            desc="Pintar parcelas por zona, FOT, m² edificables o inundación"
            active={Boolean(exploreIndicator)}
            onClick={() => onSetExploreIndicator(exploreIndicator ? null : "zona")}
            badge={exploreIndicator ? "Activo" : undefined}
            badgeColor="text-amber-300"
          >
            {exploreIndicator && (
              <div className="mt-2 space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  {EXPLORE_INDICATORS.map(ind => (
                    <MiniButton
                      key={ind.id}
                      label={ind.label}
                      active={exploreIndicator === ind.id}
                      onClick={() => onSetExploreIndicator(ind.id)}
                    />
                  ))}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {EXPLORE_INDICATORS.find(i => i.id === exploreIndicator)?.desc}
                </div>
                {exploreLegend?.loading ? <LoadingSpinner /> : (
                  <LegendList items={exploreLegend?.legend ?? []} />
                )}
                {exploreLegend?.note && (
                  <p className="text-[9px] text-muted-foreground/70">{exploreLegend.note}</p>
                )}
              </div>
            )}
          </AnalysisCard>
        )}

        {/* Cobertura de copas del arbolado */}
        {onToggleCanopy && (
          <AnalysisCard
            icon={<Trees size={14} className="text-green-400" />}
            title="Cobertura de Arbolado"
            desc="% de superficie cubierta por copas, en celdas de 100 m"
            active={canopyActive}
            onClick={onToggleCanopy}
            badge={canopyActive ? "Activo" : undefined}
            badgeColor="text-green-400"
          >
            {canopyActive && (
              <div className="mt-2 space-y-2">
                {canopyStats?.loading ? <LoadingSpinner /> : canopyStats ? (
                  <div className="space-y-1">
                    <StatRow label="Polígonos de copa" value={canopyStats.copas.toLocaleString("es-AR")} />
                    <StatRow label="Superficie de copas" value={fmtArea(canopyStats.totalCopasM2)} />
                    <StatRow label="Celdas con arbolado" value={canopyStats.celdas.toLocaleString("es-AR")} />
                  </div>
                ) : <p className="text-[10px] text-muted-foreground">No se pudo cargar la capa de arbolado.</p>}
                <LegendList items={CANOPY_LEGEND} />
                <p className="text-[9px] text-muted-foreground/70">
                  Fuente: arbol.shp municipal. Los polígonos van de una copa suelta a arboledas de varias hectáreas. Tocá un árbol de la capa
                  "Arbolado urbano" para ver su superficie y diámetro de copa.
                </p>
              </div>
            )}
          </AnalysisCard>
        )}

        {/* Cambio de cobertura verde (Sentinel-2) */}
        {onToggleVerde && (
          <AnalysisCard
            icon={<Trees size={14} className="text-emerald-400" />}
            title="Cambio de Verde 2019 → 2026"
            desc="Cobertura verde por manzana, imágenes Sentinel-2 de verano"
            active={verdeActive}
            onClick={onToggleVerde}
            badge={verdeActive ? "Activo" : undefined}
            badgeColor="text-emerald-400"
          >
            {verdeActive && (
              <div className="mt-2 space-y-2">
                {verdeStats?.loading ? <LoadingSpinner /> : verdeStats ? (
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold text-muted-foreground">Casco urbano (manzanas ≤ 2 ha)</p>
                    <StatRow label="Manzanas" value={verdeStats.casco.manzanas.toLocaleString("es-AR")} />
                    <StatRow label="Verde 2018–19 → 2025–26" value={`${verdeStats.casco.verde19.toFixed(1)} % → ${verdeStats.casco.verde26.toFixed(1)} %`} />
                    <StatRow label="Con pérdida / ganancia" value={`${verdeStats.casco.perdida} / ${verdeStats.casco.ganancia}`} />
                    <p className="pt-1 text-[10px] font-semibold text-muted-foreground">Todo el ejido analizado</p>
                    <StatRow label="Manzanas" value={verdeStats.manzanas.toLocaleString("es-AR")} />
                    <StatRow label="Verde 2018–19 → 2025–26" value={`${verdeStats.verde19.toFixed(1)} % → ${verdeStats.verde26.toFixed(1)} %`} />
                    <StatRow label="Con pérdida / ganancia" value={`${verdeStats.perdida} / ${verdeStats.ganancia}`} />
                  </div>
                ) : <p className="text-[10px] text-muted-foreground">No se pudieron cargar los datos de cobertura verde.</p>}
                <LegendList items={VERDE_LEGEND} />
                <p className="text-[9px] text-muted-foreground/70">
                  Verde = % de la manzana con NDVI ≥ 0,6 (píxel de 10 m): incluye arbolado, césped regado y huertas. Mediana de 3 escenas
                  sin nubes por verano (dic 2018 – feb 2019 y ene – mar 2026), de humedad comparable. En quintas y chacras el cambio
                  refleja cultivos y pasturas, no solo árboles. En el casco, las manzanas con pérdida fuerte tienen unas 4 veces más
                  obras nuevas por hectárea (2019–2026) que las de ganancia fuerte. Fuente: Copernicus Sentinel-2 (ESA).
                </p>
              </div>
            )}
          </AnalysisCard>
        )}

        {/* Crecida del río Uruguay */}
        {onToggleCrecida && (
          <AnalysisCard
            icon={<Waves size={14} className="text-blue-400" />}
            title="Crecida del Río Uruguay"
            desc="Altura en Colón (Prefectura) y simulación de zonas bajo agua"
            active={crecidaActive}
            onClick={onToggleCrecida}
            badge={crecidaActive ? "Activo" : undefined}
            badgeColor="text-blue-400"
          >
            {crecidaActive && (
              <div className="mt-2 space-y-2" onClick={(e) => e.stopPropagation()}>
                {crecidaLectura === undefined ? <LoadingSpinner /> : crecidaLectura ? (
                  <div className="space-y-1">
                    <StatRow label="Altura actual (Prefectura)" value={`${crecidaLectura.altura.toFixed(2)} m`} />
                    <StatRow label="Variación / estado" value={`${crecidaLectura.variacion != null ? (crecidaLectura.variacion > 0 ? "+" : "") + crecidaLectura.variacion.toFixed(2) + " m" : "—"} · ${crecidaLectura.estado ?? "—"}`} />
                    <StatRow label="Lectura" value={crecidaLectura.fecha ?? "—"} />
                    <StatRow label="Cota del agua (IGN)" value={`${cotaIgn(crecidaLectura.altura).toFixed(2)} m`} />
                    {crecidaHistorico.length > 1 && (() => {
                      const max = crecidaHistorico.reduce((m, p) => (p.altura > m.altura ? p : m), crecidaHistorico[0]);
                      const ult = crecidaHistorico[crecidaHistorico.length - 1];
                      return (
                        <>
                          <StatRow label="Máx. últimos 12 meses" value={`${max.altura.toFixed(2)} m (${max.fecha.slice(0, 10).split("-").reverse().join("/")})`} />
                          <p className="text-[10px] text-muted-foreground">
                            Histórico Prefectura hasta {ult.fecha.slice(0, 10).split("-").reverse().join("/")}:{" "}
                            {crecidaHistorico.slice(-6).map((p) => p.altura.toFixed(2)).join(" → ")} m
                          </p>
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <p className="text-[10px] text-muted-foreground">No se pudo leer la altura de Prefectura. La simulación sigue disponible.</p>
                )}
                {crecidaNivel != null && onCrecidaNivel && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Simular altura del hidrómetro</span>
                      <span className="font-semibold text-foreground">{crecidaNivel.toFixed(1)} m · cota {cotaIgn(crecidaNivel).toFixed(2)} IGN</span>
                    </div>
                    <input
                      type="range" min={NIVEL_MIN} max={NIVEL_MAX} step={0.1} value={crecidaNivel}
                      onChange={(e) => onCrecidaNivel(Number(e.target.value))}
                      className="w-full accent-blue-500" aria-label="Altura del río en Colón"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[
                        ...(crecidaLectura ? [{ l: "Actual", v: crecidaLectura.altura }] : []),
                        { l: `Alerta ${NIVEL_ALERTA.toFixed(2)}`, v: NIVEL_ALERTA },
                        { l: `Evacuación ${NIVEL_EVACUACION.toFixed(2)}`, v: NIVEL_EVACUACION },
                        { l: `2024: ${NIVEL_2024.toFixed(2)}`, v: NIVEL_2024 },
                        { l: `Dic. 2009: ${NIVEL_2009.toFixed(2)}`, v: NIVEL_2009 },
                        { l: `Récord ${NIVEL_RECORD.toFixed(2)} (ene. 2016)`, v: NIVEL_RECORD },
                      ].map((b) => (
                        <button key={b.l} type="button" onClick={() => onCrecidaNivel(Math.round(b.v * 10) / 10)}
                          className="px-2 py-0.5 text-[10px] rounded border border-border text-muted-foreground hover:text-foreground hover:border-blue-400/60">
                          {b.l}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {crecidaStats?.loading ? <LoadingSpinner /> : crecidaStats ? (
                  <div className="space-y-1">
                    <StatRow label="Parcelas con agua" value={crecidaStats.parcelas.toLocaleString("es-AR")} />
                    <StatRow label="Parcelas ≥ 50 % bajo agua" value={crecidaStats.mitad.toLocaleString("es-AR")} />
                    <StatRow label="Manzanas con agua" value={crecidaStats.manzanas.toLocaleString("es-AR")} />
                  </div>
                ) : null}
                <LegendList items={CRECIDA_LEGEND} />
                <p className="text-[9px] text-muted-foreground/70">
                  Altura: Prefectura Naval Argentina (registro sin validar; no reemplaza los avisos oficiales de Prefectura,
                  INA o Defensa Civil). Simulación: terreno por debajo de la cota del agua y conectado al río, con un modelo de
                  terreno de 5 m armado con las curvas de nivel municipales y completado con el MDE 30 m del IGN; cero de la escala de Colón −0,26 m IGN (INA-CARU 2019).
                  No considera defensas, desagües ni la dinámica de la crecida; en los fondos de arroyos puede sobrestimar. Contraste con
                  fotos de dic. 2009 (capa "Registro crecida 2009"): coincide frente al río; en el bajo de Hernández, Evita y Vieytes el
                  agua entró antes por desagües y la simulación lo subestima; en la costanera norte (A. Peyret, Paysandú y Belgrano) la mancha
                  sigue la cota reglamentaria de las curvas municipales y puede diferir de la realidad por rellenos, pavimentos y
                  obras recientes (en fotos de 2009 el terreno de algunos lotes resultó 1 a 3,5 m más alto). Las construcciones por
                  debajo de la cota de inundación, con o sin permiso, sí quedan afectadas.
                </p>
              </div>
            )}
          </AnalysisCard>
        )}

        {/* Impermeabilización del suelo */}
        {onToggleImperm && (
          <AnalysisCard
            icon={<Droplets size={14} className="text-sky-400" />}
            title="Impermeabilización del Suelo"
            desc="Superficie sellada estimada por manzana y parcela"
            active={impermActive}
            onClick={onToggleImperm}
            badge={impermActive ? "Activo" : undefined}
            badgeColor="text-sky-400"
          >
            {impermActive && (
              <div className="mt-2 space-y-2">
                {impermStats?.loading ? <LoadingSpinner /> : impermStats ? (
                  <div className="space-y-1">
                    <ImpermBlock title="Casco urbano (manzanas ≤ 2 ha)" r={impermStats.casco} />
                    <ImpermBlock title="Todo el ejido analizado" r={impermStats.todo} />
                  </div>
                ) : <p className="text-[10px] text-muted-foreground">No se pudieron cargar los datos de impermeabilización.</p>}
                <LegendList items={IMPERM_LEGEND} />
                <p className="text-[9px] text-muted-foreground/70">
                  Sellado = techos cubiertos y semicubiertos del catastro + piletas + superficie sin vegetación (solados,
                  cocheras, patios abiertos, tierra compactada o suelo desnudo), estimada con Sentinel-2 (10 m, verano 2025–26).
                  No incluye calles. Para comparar con el suelo absorbente exigido por zona: Explorar Parcelas → Suelo absorbente.
                  Una copa sobre un patio pavimentado cuenta como verde. C ponderado con techo 0,90, sin vegetación 0,80 y verde 0,20.
                  El valor de cada parcela está en su ficha.
                </p>
              </div>
            )}
          </AnalysisCard>
        )}

        {/* Densidad edilicia */}
        <AnalysisCard
          icon={<Map size={14} className="text-purple-400" />}
          title="Densidad Edilicia"
          desc="Mapa de calor de edificaciones por manzana"
          active={densidadActive}
          onClick={() => { onActivateDensidad(); }}
          badge={densidadActive ? "Activo" : undefined}
          badgeColor="text-purple-400"
        >
          {densidadActive && (
            <div className="mt-2 space-y-1.5">
              <div className="text-[10px] text-muted-foreground">Ocupación del suelo: superficie edificada en PB / superficie de la manzana</div>
              <LegendList items={[
                { color: "#0f172a", label: "Sin edificación" },
                { color: "#1e3a5f", label: "≈ 15 %" },
                { color: "#1d4ed8", label: "≈ 30 %" },
                { color: "#f59e0b", label: "≈ 45 %" },
                { color: "#ef4444", label: "≥ 60 %" },
              ]} />
            </div>
          )}
        </AnalysisCard>

        {/* Obras temporal heatmap */}
        <AnalysisCard
          icon={<BarChart2 size={14} className="text-cyan-400" />}
          title="Calor de Obras por Periodo"
          desc="Mapa de calor por barrios segun anos seleccionados"
          active={obrasHeatmapActive}
          onClick={() => { onToggleObrasHeatmap(); if (!obrasHeatmapActive) setActive("obrasHeat"); }}
          badge={obrasHeatmapActive ? "Activo" : undefined}
          badgeColor="text-cyan-400"
        >
          {obrasHeatmapActive && (
            <div className="mt-2 space-y-2">
              <div>
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Periodo</div>
                <div className="grid grid-cols-2 gap-1">
                  <MiniButton label="Todos" active={obrasYearPreset === "all"} onClick={() => onSelectObrasPreset("all")} />
                  <MiniButton label="Ano actual" active={obrasYearPreset === "current"} onClick={() => onSelectObrasPreset("current")} />
                  <MiniButton label="Ultimos 3" active={obrasYearPreset === "last3"} onClick={() => onSelectObrasPreset("last3")} />
                  <MiniButton label="Ultimos 5" active={obrasYearPreset === "last5"} onClick={() => onSelectObrasPreset("last5")} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Anos</div>
                  <button type="button" onClick={onSelectAllObrasYears} className="text-[10px] text-primary hover:underline">Todos</button>
                </div>
                <div className="grid grid-cols-4 gap-1 max-h-40 overflow-y-auto pr-1">
                  {obrasYearOptions.map((year) => (
                    <MiniButton
                      key={year}
                      label={String(year)}
                      active={selectedObrasYears.includes(year)}
                      onClick={() => onToggleObrasYear(year)}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">Metrica</div>
                <div className="grid grid-cols-2 gap-1">
                  <MiniButton label="Cantidad" active={obrasHeatmapMetric === "count"} onClick={() => onSetObrasHeatmapMetric("count")} />
                  <MiniButton label="m2" active={obrasHeatmapMetric === "m2"} onClick={() => onSetObrasHeatmapMetric("m2")} />
                </div>
              </div>

              {obrasHeatStats && (
                <div className="text-[10px] text-muted-foreground pt-1 space-y-1">
                  <div>Barrios con obras: <span className="text-foreground">{obrasHeatStats.barriosConObras}</span></div>
                  <div>Max. obras en un barrio: <span className="text-foreground">{obrasHeatStats.maxCount.toLocaleString("es-AR")}</span></div>
                  <div>Max. m2 declarados: <span className="text-foreground">{Math.round(obrasHeatStats.maxM2).toLocaleString("es-AR")} m²</span></div>
                </div>
              )}

              {obrasHeatBarrioData.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const period = selectedObrasYears.length > 0 ? selectedObrasYears.join("-") : "todos";
                    const header = "Barrio,Obras,m2_declarados";
                    const rows = obrasHeatBarrioData
                      .map(r => `"${r.barrio}",${r.count},${Math.round(r.m2)}`)
                      .join("\n");
                    const meta = `# Calor de obras por barrio - Periodo: ${period}\n`;
                    const blob = new Blob([meta + header + "\n" + rows], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `obras-barrios-${period}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="mt-2 flex items-center gap-1.5 w-full justify-center px-2 py-1.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-[10px] font-semibold hover:bg-cyan-500/20 transition-colors"
                >
                  <Download size={11} />
                  Exportar CSV ({obrasHeatBarrioData.length} barrios)
                </button>
              )}
            </div>
          )}
        </AnalysisCard>

        {/* Zonificación */}
        <AnalysisCard
          icon={<PieChart size={14} className="text-emerald-400" />}
          title="Distribución por Zonas"
          desc="Superficie y cantidad de polígonos por zona normativa"
          active={active === "zonas"}
          onClick={() => { if (canRunAnalysis) handleActivate("zonas"); }}
          locked={!canRunAnalysis}
        >
          {active === "zonas" && (
            loading ? <LoadingSpinner /> :
            zonaStats ? (
              <div className="mt-2 space-y-1.5">
                {zonaStats.slice(0, 8).map(z => (
                  <div key={z.zona} className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] text-foreground/80 truncate">{z.zona || "Sin clasificar"}</div>
                      <div className="h-1 rounded-full bg-emerald-500/15 mt-0.5 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-400/60"
                          style={{ width: `${Math.min(100, (z.area / (zonaStats[0]?.area || 1)) * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div className="text-[10px] text-muted-foreground flex-shrink-0">{fmtArea(z.area)}</div>
                  </div>
                ))}
                <p className="text-[9px] text-muted-foreground/50 pt-1">* Área aproximada. Datos: Ord. 130/22</p>
              </div>
            ) : <p className="text-[10px] text-muted-foreground mt-1">Sin datos de zonificación cargados.</p>
          )}
        </AnalysisCard>

        {/* Superficie construida */}
        <AnalysisCard
          icon={<TrendingUp size={14} className="text-amber-400" />}
          title="Superficie Construida"
          desc="Área edificada total y promedio por parcela"
          active={active === "superficie"}
          onClick={() => { if (canRunAnalysis) handleActivate("superficie"); }}
          locked={!canRunAnalysis}
        >
          {active === "superficie" && (
            loading ? <LoadingSpinner /> :
            surpStats ? (
              <div className="mt-2 space-y-1.5">
                <StatRow label="Total parcelas" value={surpStats.totalParcelas.toLocaleString("es-AR")} />
                <StatRow label="Edificios PB" value={surpStats.totalEdif.toLocaleString("es-AR")} />
                <StatRow label="Sup. total edificada" value={fmtArea(surpStats.totalArea)} />
                <StatRow label="Sup. prom. parcela" value={fmtArea(surpStats.avgAreaParcela)} />
                <p className="text-[9px] text-muted-foreground/50 pt-1">* Solo edificios de PB incluidos.</p>
              </div>
            ) : <p className="text-[10px] text-muted-foreground mt-1">No se pudieron cargar las capas.</p>
          )}
        </AnalysisCard>

        {/* Future: Pendiente topográfica */}
        <AnalysisCard
          icon={<BarChart2 size={14} className="text-sky-400" />}
          title="Análisis Topográfico"
          desc="Pendientes y cuencas hidrográficas a partir de curvas de nivel"
          active={false}
          onClick={() => {}}
          comingSoon
        />

        {/* Future: Excel/CSV */}
        <AnalysisCard
          icon={<FileSpreadsheet size={14} className="text-teal-400" />}
          title="Análisis desde Planilla"
          desc="Cargá un Excel o CSV para generar mapas temáticos automáticos"
          active={false}
          onClick={() => {}}
          comingSoon
        />

        <div className="text-[9px] text-muted-foreground/50 pt-2 text-center">
          Los análisis "próximamente" se habilitarán a medida que se carguen los datos GIS.
        </div>
      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function AnalysisCard({
  icon, title, desc, active, onClick, badge, badgeColor, children, locked, comingSoon,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  active: boolean;
  onClick: () => void;
  badge?: string;
  badgeColor?: string;
  children?: React.ReactNode;
  locked?: boolean;
  comingSoon?: boolean;
}) {
  return (
    <div className={`rounded-xl border transition-all overflow-hidden ${
      active ? "border-primary/30 bg-primary/5" : "border-border bg-card/20"
    } ${locked || comingSoon ? "opacity-50" : ""}`}>
      <button
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left"
        onClick={onClick}
        disabled={locked || comingSoon}
      >
        <div className="flex-shrink-0">{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">{title}</span>
            {badge && <span className={`text-[9px] font-bold ${badgeColor}`}>{badge}</span>}
            {locked && <span className="text-[9px] text-amber-400/70">🔒 Requiere login</span>}
            {comingSoon && <span className="text-[9px] text-muted-foreground/50">Próximamente</span>}
          </div>
          <div className="text-[10px] text-muted-foreground truncate">{desc}</div>
        </div>
        <ChevronRight size={13} className={`flex-shrink-0 text-muted-foreground transition-transform ${active ? "rotate-90" : ""}`} />
      </button>
      {children && (
        <div className="px-3 pb-3 border-t border-border/30">{children}</div>
      )}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <span className="text-[10px] font-semibold text-foreground">{value}</span>
    </div>
  );
}

function MiniButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-2 py-1 rounded text-[10px] border ${active ? "bg-primary/20 border-primary/40 text-primary" : "border-border text-muted-foreground"}`}
    >
      {label}
    </button>
  );
}

function LegendList({ items }: { items: LegendItem[] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-0.5 max-h-40 overflow-y-auto pr-1">
      {items.map(it => (
        <div key={it.label} className="flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-sm flex-shrink-0 border border-white/10" style={{ background: it.color }} />
          <span className="text-[10px] text-foreground/80 truncate">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center py-3 gap-2">
      <Loader2 size={14} className="animate-spin text-primary" />
      <span className="text-[10px] text-muted-foreground">Calculando...</span>
    </div>
  );
}

function ImpermBlock({ title, r }: { title: string; r: ImpermResumen }) {
  return (
    <>
      <p className="pt-1 text-[10px] font-semibold text-muted-foreground">{title}</p>
      <StatRow label="Manzanas" value={r.manzanas.toLocaleString("es-AR")} />
      <StatRow label="Sellado estimado" value={`${(r.techo + r.sinVeg).toFixed(1)} %`} />
      <StatRow label="Techos / sin veg. / verde" value={`${r.techo.toFixed(0)} / ${r.sinVeg.toFixed(0)} / ${r.verde.toFixed(0)} %`} />
      <StatRow label="Coef. de escorrentía C" value={r.c.toFixed(2)} />
    </>
  );
}
