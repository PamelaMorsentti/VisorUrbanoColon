import * as React from "react"
import {
  MapContainer, TileLayer, Marker, Popup, GeoJSON, useMapEvents,
} from "react-leaflet"
import { useGetArbolesGeoJson } from "@workspace/api-client-react"
import { createTreeIcon, COLON_COORDS, DEFAULT_ZOOM } from "@/lib/map-utils"
import { formatEstado, formatFuente } from "@/lib/formatters"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Link } from "wouter"
import { Card } from "@/components/ui/card"
import { Loader2, Layers, MapPin, Cpu, TreePine, ExternalLink } from "lucide-react"
import type L from "leaflet"

// Fix Leaflet's default icon
import Leaflet from "leaflet";
delete (Leaflet.Icon.Default.prototype as any)._getIconUrl;
Leaflet.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// ── Types ─────────────────────────────────────────────────────────────────────
type LayerKey = "calles" | "parcelas";
const API_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ── Map bounds hook ───────────────────────────────────────────────────────────
function BoundsTracker({ onChange }: { onChange: (b: L.LatLngBounds) => void }) {
  const map = useMapEvents({
    moveend: () => onChange(map.getBounds()),
    zoomend: () => onChange(map.getBounds()),
  });
  React.useEffect(() => { onChange(map.getBounds()); }, []);
  return null;
}

// ── Cadastral GeoJSON layers ──────────────────────────────────────────────────
interface CadastralLayerProps {
  url: string;
  style: L.PathOptions;
  onEachFeature?: (feature: any, layer: L.Layer) => void;
}

function CadastralLayer({ url, style, onEachFeature }: CadastralLayerProps) {
  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(false);
  const keyRef = React.useRef(0);

  React.useEffect(() => {
    setLoading(true);
    fetch(url)
      .then((r) => r.json())
      .then((d) => { keyRef.current++; setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [url]);

  if (loading || !data) return null;
  return (
    <GeoJSON
      key={keyRef.current}
      data={data}
      style={() => style}
      onEachFeature={onEachFeature}
    />
  );
}

// ── Parcela popup binder ──────────────────────────────────────────────────────
function parcelaOnEachFeature(feature: any, layer: L.Layer) {
  if (!feature.properties) return;
  const p = feature.properties;
  const area = p.area ? `${Number(p.area).toLocaleString("es-AR", { maximumFractionDigits: 0 })} m²` : "N/D";
  const html = `
    <div style="min-width:180px;font-family:system-ui,sans-serif;font-size:13px">
      <div style="font-weight:700;font-size:14px;margin-bottom:6px">Parcela Catastral</div>
      <table style="border-collapse:collapse;width:100%">
        <tr><td style="color:#666;padding:2px 6px 2px 0">NCP</td><td style="font-weight:600">${p.ncp ?? "—"}</td></tr>
        <tr><td style="color:#666;padding:2px 6px 2px 0">Manzana</td><td>${p.lmanz ?? p.nmanz ?? "—"}</td></tr>
        <tr><td style="color:#666;padding:2px 6px 2px 0">Parcela</td><td>${p.nparc ?? "—"}</td></tr>
        <tr><td style="color:#666;padding:2px 6px 2px 0">Área</td><td>${area}</td></tr>
        ${p.nombre ? `<tr><td style="color:#666;padding:2px 6px 2px 0">Nombre</td><td>${p.nombre}</td></tr>` : ""}
      </table>
      ${p.ncp ? `<a href="#" onclick="window.location.href='/inventario?parcela_id=${encodeURIComponent(p.ncp)}'; return false;"
        style="display:block;margin-top:8px;color:#2563eb;text-decoration:underline;font-size:12px">
        Ver árboles en esta parcela →</a>` : ""}
    </div>`;
  (layer as L.Path).bindPopup(html);
}

// ── Tree markers ──────────────────────────────────────────────────────────────
function TreeMarkers({ geojson }: { geojson: any }) {
  if (!geojson?.features) return null;
  return (
    <>
      {geojson.features.map((feature: any) => {
        const arbol = feature.properties;
        const coords = feature.geometry.coordinates;
        if (!coords || coords.length < 2) return null;
        return (
          <Marker
            key={arbol.id}
            position={[coords[1], coords[0]]}
            icon={createTreeIcon(arbol.estado)}
          >
            <Popup className="custom-popup">
              <div className="p-1 min-w-[200px]">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold font-display text-lg leading-tight">
                    {arbol.especie || "Especie no definida"}
                  </h3>
                  <Badge
                    variant={
                      arbol.estado === "bueno" ? "success" :
                      arbol.estado === "regular" ? "warning" :
                      arbol.estado === "malo" ? "error" : "neutral"
                    }
                    className="ml-2 whitespace-nowrap"
                  >
                    {formatEstado(arbol.estado)}
                  </Badge>
                </div>
                <div className="space-y-1 text-sm text-muted-foreground mb-3">
                  <p><strong>ID:</strong> #{arbol.id}</p>
                  {arbol.calle && <p><strong>Ubicación:</strong> {arbol.calle} {arbol.numero_aproximado}</p>}
                  {arbol.parcela_id && <p><strong>Parcela:</strong> {arbol.parcela_id}</p>}
                  <p><strong>Fuente:</strong> {formatFuente(arbol.fuente_dato)}</p>
                </div>
                <Link href={`/arboles/${arbol.id}`} className="w-full inline-block">
                  <Button size="sm" className="w-full">Ver Detalles</Button>
                </Link>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

// ── Detection status type ─────────────────────────────────────────────────────
type DeteccionStatus = "idle" | "loading" | "done" | "error";

// ── Main component ────────────────────────────────────────────────────────────
export default function InteractiveMap() {
  const { data: geojson, isLoading } = useGetArbolesGeoJson();
  const [visibleLayers, setVisibleLayers] = React.useState<Set<LayerKey>>(new Set());
  const [mapBounds, setMapBounds] = React.useState<L.LatLngBounds | null>(null);

  // Detection IA state
  const [detStatus, setDetStatus] = React.useState<DeteccionStatus>("idle");
  const [detResult, setDetResult] = React.useState<{ insertados: number; fuente: string } | null>(null);
  const [detError, setDetError] = React.useState<string | null>(null);

  function toggleLayer(key: LayerKey) {
    setVisibleLayers((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }

  async function runDeteccion(tipo: "osm" | "vision") {
    if (!mapBounds) return;
    setDetStatus("loading");
    setDetResult(null);
    setDetError(null);

    const sw = mapBounds.getSouthWest();
    const ne = mapBounds.getNorthEast();
    const params = new URLSearchParams({
      minLat: String(sw.lat),
      minLng: String(sw.lng),
      maxLat: String(ne.lat),
      maxLng: String(ne.lng),
    });

    try {
      const resp = await fetch(`${API_BASE}/api/deteccion/${tipo}?${params}`, { method: "POST" });
      const json = await resp.json();
      if (!resp.ok) {
        setDetError(json.error ?? "Error desconocido");
        setDetStatus("error");
        return;
      }
      setDetResult({
        insertados: json.insertados ?? 0,
        fuente: tipo === "osm" ? "OpenStreetMap" : "Gemini Vision",
      });
      setDetStatus("done");
    } catch (e: any) {
      setDetError(e?.message ?? "Error de red");
      setDetStatus("error");
    }
  }

  return (
    <div className="relative h-[calc(100vh-4rem)] lg:h-screen w-full flex flex-col md:flex-row">
      {/* Map */}
      <div className="flex-1 relative z-0">
        <MapContainer
          center={COLON_COORDS}
          zoom={DEFAULT_ZOOM}
          className="h-full w-full"
          zoomControl={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <BoundsTracker onChange={setMapBounds} />

          {/* Cadastral layers */}
          {visibleLayers.has("calles") && (
            <CadastralLayer
              url={`${API_BASE}/api/calles/geojson`}
              style={{ color: "#94a3b8", weight: 1.5, opacity: 0.8 }}
            />
          )}
          {visibleLayers.has("parcelas") && (
            <CadastralLayer
              url={`${API_BASE}/api/parcelas/geojson`}
              style={{ color: "#64748b", weight: 0.8, opacity: 0.6, fillOpacity: 0.05 }}
              onEachFeature={parcelaOnEachFeature}
            />
          )}

          <TreeMarkers geojson={geojson} />
        </MapContainer>

        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 z-10 bg-background/50 backdrop-blur-sm flex items-center justify-center">
            <div className="bg-card p-4 rounded-xl shadow-lg flex items-center space-x-3">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="font-medium">Cargando datos espaciales...</span>
            </div>
          </div>
        )}
      </div>

      {/* Side panel */}
      <Card className="absolute bottom-6 left-6 z-[400] w-64 md:relative md:bottom-auto md:left-auto md:h-full md:border-y-0 md:border-r-0 md:rounded-none md:w-80 flex flex-col overflow-hidden">
        <div className="p-4 border-b">
          <h2 className="font-display font-bold flex items-center gap-2">
            <Layers className="w-4 h-4" />
            Capas y Detección
          </h2>
        </div>

        <div className="p-4 flex-1 overflow-auto space-y-6">
          {/* Layer toggles */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Catastro</h3>
            <div className="space-y-2">
              <LayerToggle
                label="Calles"
                color="#94a3b8"
                lineStyle
                active={visibleLayers.has("calles")}
                onToggle={() => toggleLayer("calles")}
              />
              <LayerToggle
                label="Parcelas"
                color="#64748b"
                active={visibleLayers.has("parcelas")}
                onToggle={() => toggleLayer("parcelas")}
                note="~9 MB"
              />
            </div>
          </div>

          {/* Tree legend */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Estado Sanitario</h3>
            <div className="space-y-2.5">
              {[
                { color: "#16a34a", label: "Bueno" },
                { color: "#f97316", label: "Regular" },
                { color: "#dc2626", label: "Malo" },
                { color: "#6b7280", label: "Sin dato" },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-3">
                  <div className="w-3.5 h-3.5 rounded-full border-2 border-white shadow-sm flex-shrink-0" style={{ backgroundColor: color }} />
                  <span className="text-sm">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Detección IA */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              Detección Automática
            </h3>
            <p className="text-xs text-muted-foreground mb-3 leading-relaxed">
              Busca árboles en la zona visible del mapa y los agrega como candidatos para revisión.
            </p>
            <div className="space-y-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                disabled={detStatus === "loading" || !mapBounds}
                onClick={() => runDeteccion("osm")}
              >
                {detStatus === "loading" ? <Loader2 className="w-4 h-4 animate-spin" /> : <TreePine className="w-4 h-4" />}
                Importar desde OSM
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2"
                disabled={detStatus === "loading" || !mapBounds}
                onClick={() => runDeteccion("vision")}
              >
                {detStatus === "loading" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
                Analizar con Gemini
              </Button>
            </div>

            {/* Status feedback */}
            {detStatus === "loading" && (
              <div className="mt-3 text-xs text-muted-foreground flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                Procesando...
              </div>
            )}
            {detStatus === "done" && detResult && (
              <div className="mt-3 p-2.5 rounded-lg bg-green-50 border border-green-200 text-xs">
                <p className="font-semibold text-green-800">
                  ✓ {detResult.insertados} candidatos importados
                </p>
                <p className="text-green-700 mt-0.5">Fuente: {detResult.fuente}</p>
                <Link href="/inventario?borrador=true">
                  <span className="text-green-600 underline flex items-center gap-1 mt-1.5 cursor-pointer">
                    Revisar candidatos <ExternalLink className="w-3 h-3" />
                  </span>
                </Link>
              </div>
            )}
            {detStatus === "error" && detError && (
              <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                Error: {detError}
              </div>
            )}
          </div>

          <div className="pt-2">
            <Link href="/arboles/nuevo">
              <Button className="w-full" size="sm">
                <MapPin className="w-4 h-4 mr-2" />
                Registrar Árbol
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ── Helper sub-component ──────────────────────────────────────────────────────
function LayerToggle({
  label, color, lineStyle = false, active, onToggle, note,
}: {
  label: string;
  color: string;
  lineStyle?: boolean;
  active: boolean;
  onToggle: () => void;
  note?: string;
}) {
  return (
    <button
      onClick={onToggle}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
        active ? "bg-accent" : "hover:bg-muted"
      }`}
    >
      {lineStyle ? (
        <div className="w-5 h-0.5 rounded flex-shrink-0" style={{ backgroundColor: color }} />
      ) : (
        <div className="w-3.5 h-3.5 rounded-sm border flex-shrink-0" style={{ borderColor: color, backgroundColor: active ? color + "20" : "transparent" }} />
      )}
      <span className="flex-1 text-left font-medium">{label}</span>
      {note && <span className="text-[10px] text-muted-foreground">{note}</span>}
      <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 ${active ? "bg-primary border-primary" : "border-muted-foreground"}`} />
    </button>
  );
}
