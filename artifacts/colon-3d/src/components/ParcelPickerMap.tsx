import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { X, Loader2 } from "lucide-react";
import { DARK_BASE } from "@/components/BaseMapSelector";

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");
const COLON: L.LatLngTuple = [-32.2205, -58.1435];

type Feature = { type: "Feature"; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } };
let parcelasCache: Promise<{ features: Feature[] }> | null = null;

function cargarParcelas() {
  if (!parcelasCache) {
    parcelasCache = fetch(`${BASE_PATH}/data/Parcela.geojson`).then(r => {
      if (!r.ok) throw new Error("No se pudo cargar la capa de parcelas");
      return r.json();
    });
    parcelasCache.catch(() => { parcelasCache = null; });
  }
  return parcelasCache;
}

/** Centroide simple del anillo exterior → [lon, lat]. */
function centroide(geom: Feature["geometry"]): [number, number] | null {
  const ring = (geom.type === "Polygon"
    ? (geom.coordinates as number[][][])[0]
    : geom.type === "MultiPolygon" ? (geom.coordinates as number[][][][])[0]?.[0] : null) as number[][] | null;
  if (!ring?.length) return null;
  let sx = 0, sy = 0;
  for (const c of ring) { sx += c[0]; sy += c[1]; }
  return [sx / ring.length, sy / ring.length];
}

export interface ParcelaElegida {
  ncp: string | null;
  lon: number;
  lat: number;
}

/**
 * Mapa para elegir la parcela de una obra. Clic en una parcela: toma su
 * nomenclatura y el centro. Clic fuera de parcelas: solo la ubicación.
 */
export default function ParcelPickerMap({
  ncpInicial, lonInicial, latInicial, onElegir, onCerrar,
}: {
  ncpInicial?: string;
  lonInicial?: number | null;
  latInicial?: number | null;
  onElegir: (p: ParcelaElegida) => void;
  onCerrar: () => void;
}) {
  const divRef = useRef<HTMLDivElement | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<ParcelaElegida | null>(null);

  useEffect(() => {
    if (!divRef.current) return;
    const map = L.map(divRef.current, { preferCanvas: true, zoomControl: true }).setView(COLON, 15);
    const nativo = (DARK_BASE as { maxNativeZoom?: number }).maxNativeZoom ?? 16;
    L.tileLayer(DARK_BASE.url, { maxZoom: 20, maxNativeZoom: nativo, attribution: DARK_BASE.attribution }).addTo(map);
    if (DARK_BASE.labelsUrl) L.tileLayer(DARK_BASE.labelsUrl, { maxZoom: 20, maxNativeZoom: nativo, pane: "shadowPane" }).addTo(map);

    const marcador = L.circleMarker(COLON, { radius: 7, color: "#fff", weight: 2, fillColor: "#f59e0b", fillOpacity: 1 });
    if (lonInicial != null && latInicial != null) {
      marcador.setLatLng([latInicial, lonInicial]).addTo(map);
      map.setView([latInicial, lonInicial], 18);
    }
    let resaltada: L.Path | null = null;
    const estiloBase: L.PathOptions = { color: "#64748b", weight: 0.6, fillColor: "#334155", fillOpacity: 0.12 };
    const estiloSel: L.PathOptions = { color: "#facc15", weight: 2.5, fillColor: "#facc15", fillOpacity: 0.3 };

    const elegir = (p: ParcelaElegida, capa?: L.Path) => {
      if (resaltada) resaltada.setStyle(estiloBase);
      resaltada = capa ?? null;
      if (capa) { capa.setStyle(estiloSel); capa.bringToFront(); }
      marcador.setLatLng([p.lat, p.lon]).addTo(map);
      setElegida(p);
    };

    let vivo = true;
    cargarParcelas()
      .then(fc => {
        if (!vivo) return;
        const capa = L.geoJSON(fc as unknown as GeoJSON.GeoJsonObject, {
          style: () => estiloBase,
          onEachFeature: (f, layer) => {
            const ncp = String((f.properties as Record<string, unknown>)?.NCP ?? "");
            layer.on("click", (ev: L.LeafletMouseEvent) => {
              L.DomEvent.stopPropagation(ev);
              const c = centroide(f.geometry as Feature["geometry"]);
              const [lon, lat] = c ?? [ev.latlng.lng, ev.latlng.lat];
              elegir({ ncp: ncp || null, lon, lat }, layer as L.Path);
            });
            if (ncpInicial && ncp === ncpInicial) {
              setTimeout(() => {
                const c = centroide(f.geometry as Feature["geometry"]);
                (layer as L.Path).setStyle(estiloSel);
                resaltada = layer as L.Path;
                if (c && (lonInicial == null || latInicial == null)) map.setView([c[1], c[0]], 18);
              }, 0);
            }
          },
        }).addTo(map);
        capa.bringToBack();
        setCargando(false);
      })
      .catch(e => { if (vivo) { setError(e instanceof Error ? e.message : String(e)); setCargando(false); } });

    map.on("click", (ev: L.LeafletMouseEvent) => elegir({ ncp: null, lon: ev.latlng.lng, lat: ev.latlng.lat }));
    setTimeout(() => map.invalidateSize(), 50);
    return () => { vivo = false; map.remove(); };
  }, [ncpInicial, lonInicial, latInicial]);

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-3" style={{ background: "rgba(0,0,0,0.7)" }}>
      <div className="w-full max-w-4xl h-[85vh] rounded-xl border border-border overflow-hidden flex flex-col" style={{ background: "hsl(220 16% 12%)" }}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div>
            <div className="text-sm font-semibold text-foreground">Elegir parcela de la obra</div>
            <div className="text-[11px] text-muted-foreground">Clic en una parcela toma su nomenclatura y el centro. Clic fuera de parcelas marca solo la ubicación.</div>
          </div>
          <button onClick={onCerrar} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>
        <div className="relative flex-1">
          <div ref={divRef} className="absolute inset-0" data-testid="parcel-picker-map" />
          {cargando && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-black/70 text-foreground">
              <Loader2 size={12} className="animate-spin" /> Cargando parcelas…
            </div>
          )}
          {error && <div className="absolute top-3 left-3 z-[1000] text-xs px-3 py-1.5 rounded-lg bg-red-900/80 text-red-100">{error}</div>}
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-border text-xs">
          <div className="text-muted-foreground min-w-0 truncate">
            {elegida
              ? <>Parcela: <span className="text-foreground font-mono">{elegida.ncp ?? "sin parcela"}</span> · {elegida.lat.toFixed(6)}, {elegida.lon.toFixed(6)}</>
              : "Ninguna selección todavía"}
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button onClick={onCerrar} className="px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground">Cancelar</button>
            <button
              disabled={!elegida}
              onClick={() => elegida && onElegir(elegida)}
              className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground disabled:opacity-50"
            >
              Usar esta ubicación
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
