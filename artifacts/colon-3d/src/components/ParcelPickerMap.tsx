import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { X, Loader2, Search } from "lucide-react";
import { DARK_BASE } from "@/components/BaseMapSelector";

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, "");
const COLON: L.LatLngTuple = [-32.2205, -58.1435];

type Geom = { type: string; coordinates: unknown };
type Feature = { type: "Feature"; properties: Record<string, unknown>; geometry: Geom };
type FC = { features: Feature[] };

const cache: Record<string, Promise<FC>> = {};
function cargar(nombre: string): Promise<FC> {
  if (!cache[nombre]) {
    cache[nombre] = fetch(`${BASE_PATH}/data/${nombre}`).then(r => {
      if (!r.ok) throw new Error(`No se pudo cargar ${nombre}`);
      return r.json() as Promise<FC>;
    });
    cache[nombre].catch(() => { delete cache[nombre]; });
  }
  return cache[nombre];
}

function anillo(geom: Geom): number[][] | null {
  if (geom.type === "Polygon") return (geom.coordinates as number[][][])[0] ?? null;
  if (geom.type === "MultiPolygon") return (geom.coordinates as number[][][][])[0]?.[0] ?? null;
  return null;
}

/** Centroide simple del anillo exterior → [lon, lat]. */
function centroide(geom: Geom): [number, number] | null {
  const ring = anillo(geom);
  if (!ring?.length) return null;
  let sx = 0, sy = 0;
  for (const c of ring) { sx += c[0]; sy += c[1]; }
  return [sx / ring.length, sy / ring.length];
}

/** Punto medio de una calle (LineString / MultiLineString) → [lat, lon]. */
function medioLinea(geom: Geom): L.LatLngTuple | null {
  const linea = geom.type === "LineString" ? (geom.coordinates as number[][])
    : geom.type === "MultiLineString" ? (geom.coordinates as number[][][])[0] : null;
  if (!linea?.length) return null;
  const m = linea[Math.floor(linea.length / 2)];
  return [m[1], m[0]];
}

const num = (v: unknown) => {
  const t = String(v ?? "").trim();
  if (!t) return null;
  const n = Number(t.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** Datos de la obra para ubicarla a mano. */
export interface DatosParaUbicar {
  legajo?: string | null;
  ubicacion?: string | null;
  direccion?: string | null;
  ncp?: string | null;
  planilla?: Record<string, unknown> | null;
}

export interface ParcelaElegida {
  ncp: string | null;
  lon: number;
  lat: number;
}

function partesNcp(ncp?: string | null) {
  const m = /^\d{6}(\d{3})(\d{3})(\d{4})--(\d{3})--$/.exec(ncp ?? "");
  return m ? { sec: +m[1], gru: +m[2], manz: +m[3], parc: +m[4] } : null;
}

type Candidato = { ncp: string; capa: L.Path; props: Record<string, unknown> };

export default function ParcelPickerMap({
  ncpInicial, lonInicial, latInicial, datos, onElegir, onCerrar,
}: {
  ncpInicial?: string;
  lonInicial?: number | null;
  latInicial?: number | null;
  datos?: DatosParaUbicar;
  onElegir: (p: ParcelaElegida) => void;
  onCerrar: () => void;
}) {
  const divRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const parcelasRef = useRef<L.GeoJSON | null>(null);
  const callesRef = useRef<L.GeoJSON | null>(null);
  const resaltadasRef = useRef<L.Path[]>([]);
  const elegirRef = useRef<(p: ParcelaElegida, capa?: L.Path) => void>(() => {});

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<ParcelaElegida | null>(null);

  const planilla = datos?.planilla ?? {};
  const partes = partesNcp(datos?.ncp ?? ncpInicial);
  const [bSec, setBSec] = useState(() => (partes?.sec ? String(partes.sec) : String(planilla.seccion_capa ?? "")));
  const [bGru, setBGru] = useState(() => (partes?.gru ? String(partes.gru) : String(planilla.grupo_capa ?? "")));
  const [bManz, setBManz] = useState(() => String(partes?.manz ?? planilla.manzana_capa ?? planilla.manzana ?? ""));
  const [bParc, setBParc] = useState(() => String(partes?.parc ?? planilla.parcela_capa ?? planilla.parcela ?? ""));
  const [bCalle, setBCalle] = useState("");
  const [candidatos, setCandidatos] = useState<Candidato[]>([]);
  const [infoBusqueda, setInfoBusqueda] = useState<string | null>(null);

  const estiloBase: L.PathOptions = useMemo(() => ({ color: "#64748b", weight: 0.6, fillColor: "#334155", fillOpacity: 0.12 }), []);
  const estiloCand: L.PathOptions = useMemo(() => ({ color: "#fb923c", weight: 2, fillColor: "#fb923c", fillOpacity: 0.25 }), []);
  const estiloSel: L.PathOptions = useMemo(() => ({ color: "#facc15", weight: 3, fillColor: "#facc15", fillOpacity: 0.35 }), []);

  useEffect(() => {
    if (!divRef.current) return;
    const map = L.map(divRef.current, { preferCanvas: true, zoomControl: true }).setView(COLON, 15);
    mapRef.current = map;
    const nativo = (DARK_BASE as { maxNativeZoom?: number }).maxNativeZoom ?? 16;
    L.tileLayer(DARK_BASE.url, { maxZoom: 20, maxNativeZoom: nativo, attribution: DARK_BASE.attribution }).addTo(map);

    const marcador = L.circleMarker(COLON, { radius: 7, color: "#fff", weight: 2, fillColor: "#f59e0b", fillOpacity: 1 });
    if (lonInicial != null && latInicial != null) {
      marcador.setLatLng([latInicial, lonInicial]).addTo(map);
      map.setView([latInicial, lonInicial], 18);
    }
    let seleccionada: L.Path | null = null;

    elegirRef.current = (p, capa) => {
      if (seleccionada) seleccionada.setStyle(resaltadasRef.current.includes(seleccionada) ? estiloCand : estiloBase);
      seleccionada = capa ?? null;
      if (capa) { capa.setStyle(estiloSel); capa.bringToFront(); }
      marcador.setLatLng([p.lat, p.lon]).addTo(map);
      marcador.bringToFront();
      setElegida(p);
    };

    // Etiquetas de manzanas (zoom ≥ 16) y calles (zoom ≥ 17), solo en la vista actual.
    const etiquetas = L.layerGroup().addTo(map);
    let calles: Feature[] = [];
    let manzanas: { latlng: L.LatLngTuple; texto: string }[] = [];
    const redibujar = () => {
      etiquetas.clearLayers();
      const z = map.getZoom();
      const b = map.getBounds().pad(0.05);
      if (z >= 16) {
        let n = 0;
        for (const m of manzanas) {
          if (n > 150) break;
          if (!b.contains(m.latlng)) continue;
          etiquetas.addLayer(L.marker(m.latlng, {
            interactive: false,
            icon: L.divIcon({ className: "", html: `<div style="transform:translate(-50%,-50%);font:600 10px system-ui;color:#93c5fd;text-shadow:0 0 3px #000,0 0 3px #000;white-space:nowrap">Mz ${m.texto}</div>` }),
          }));
          n++;
        }
      }
      if (z >= 17) {
        const usadas = new Map<string, L.Point[]>();
        let n = 0;
        for (const c of calles) {
          if (n > 60) break;
          const nombre = String(c.properties.CALLE ?? "").replace(/^CALLE\s+/i, "").replace(/[<>&"]/g, "").trim();
          const ll = medioLinea(c.geometry);
          if (!nombre || !ll || !b.contains(ll)) continue;
          const pt = map.latLngToContainerPoint(ll);
          const previas = usadas.get(nombre) ?? [];
          if (previas.some(q => q.distanceTo(pt) < 220)) continue;
          previas.push(pt); usadas.set(nombre, previas);
          etiquetas.addLayer(L.marker(ll, {
            interactive: false,
            icon: L.divIcon({ className: "", html: `<div style="transform:translate(-50%,-50%);font:600 10px system-ui;color:#e2e8f0;background:rgba(15,23,42,.75);padding:1px 4px;border-radius:3px;white-space:nowrap">${nombre}</div>` }),
          }));
          n++;
        }
      }
    };
    map.on("zoomend moveend", redibujar);

    let vivo = true;
    Promise.all([
      cargar("Parcela.geojson"),
      cargar("Calle.geojson").catch(() => ({ features: [] }) as FC),
      cargar("manzana.geojson").catch(() => ({ features: [] }) as FC),
    ])
      .then(([parc, call, manz]) => {
        if (!vivo) return;
        calles = call.features;
        manzanas = manz.features.flatMap(f => {
          const c = centroide(f.geometry);
          const mz = f.properties.MANZ;
          return c && mz ? [{ latlng: [c[1], c[0]] as L.LatLngTuple, texto: String(mz) }] : [];
        });
        callesRef.current = L.geoJSON(call as unknown as GeoJSON.GeoJsonObject, {
          style: () => ({ color: "#94a3b8", weight: 1, opacity: 0.35 }),
          interactive: false,
        }).addTo(map);
        const capa = L.geoJSON(parc as unknown as GeoJSON.GeoJsonObject, {
          style: () => estiloBase,
          onEachFeature: (f, layer) => {
            const p = (f.properties ?? {}) as Record<string, unknown>;
            const ncp = String(p.NCP ?? "");
            layer.bindTooltip(
              `<b>Sec ${p.SEC ?? "-"} · Gr ${p.GRU ?? "-"} · Mz ${p.NMANZ ?? "-"}${p.LMANZ ? String(p.LMANZ) : ""} · Pc ${p.NPARC ?? "-"}${p.LPARC ? String(p.LPARC) : ""}</b><br><span style="font-family:monospace">${ncp}</span>`,
              { sticky: true, direction: "top", opacity: 0.95 },
            );
            layer.on("click", (ev: L.LeafletMouseEvent) => {
              L.DomEvent.stopPropagation(ev);
              const c = centroide(f.geometry as Geom);
              const [lon, lat] = c ?? [ev.latlng.lng, ev.latlng.lat];
              elegirRef.current({ ncp: ncp || null, lon, lat }, layer as L.Path);
            });
            if (ncpInicial && ncp === ncpInicial) {
              setTimeout(() => {
                const c = centroide(f.geometry as Geom);
                elegirRef.current({ ncp, lon: lonInicial ?? c?.[0] ?? COLON[1], lat: latInicial ?? c?.[1] ?? COLON[0] }, layer as L.Path);
                if (c && (lonInicial == null || latInicial == null)) map.setView([c[1], c[0]], 18);
              }, 0);
            }
          },
        }).addTo(map);
        parcelasRef.current = capa;
        setCargando(false);
        redibujar();
      })
      .catch(e => { if (vivo) { setError(e instanceof Error ? e.message : String(e)); setCargando(false); } });

    map.on("click", (ev: L.LeafletMouseEvent) => elegirRef.current({ ncp: null, lon: ev.latlng.lng, lat: ev.latlng.lat }));
    setTimeout(() => map.invalidateSize(), 50);
    return () => { vivo = false; map.remove(); mapRef.current = null; };
  }, [ncpInicial, lonInicial, latInicial, estiloBase, estiloSel, estiloCand]);

  const elegirCandidato = (c: Candidato) => {
    const b = (c.capa as unknown as L.Polygon).getBounds();
    const ctr = b.getCenter();
    const geom = ((c.capa as unknown as L.GeoJSON).feature as GeoJSON.Feature | undefined)?.geometry as Geom | undefined;
    const cc = geom ? centroide(geom) : null;
    elegirRef.current({ ncp: c.ncp, lon: cc?.[0] ?? ctr.lng, lat: cc?.[1] ?? ctr.lat }, c.capa);
    mapRef.current?.fitBounds(b, { maxZoom: 19, padding: [60, 60] });
  };

  const buscarParcelas = () => {
    const capa = parcelasRef.current, map = mapRef.current;
    if (!capa || !map) return;
    const sec = num(bSec), gru = num(bGru), manz = num(bManz), parc = num(bParc);
    if (manz == null && parc == null && sec == null && gru == null) { setInfoBusqueda("Completá al menos manzana o parcela."); return; }
    for (const l of resaltadasRef.current) l.setStyle(estiloBase);
    const encontrados: Candidato[] = [];
    capa.eachLayer(l => {
      const p = ((l as L.GeoJSON).feature as GeoJSON.Feature | undefined)?.properties as Record<string, unknown> | undefined;
      if (!p) return;
      if (sec != null && Number(p.SEC) !== sec) return;
      if (gru != null && Number(p.GRU) !== gru) return;
      if (manz != null && Number(p.NMANZ) !== manz) return;
      if (parc != null && Number(p.NPARC) !== parc) return;
      encontrados.push({ ncp: String(p.NCP ?? ""), capa: l as L.Path, props: p });
    });
    for (const e of encontrados) { e.capa.setStyle(estiloCand); e.capa.bringToFront(); }
    resaltadasRef.current = encontrados.map(e => e.capa);
    setCandidatos(encontrados.slice(0, 40));
    if (encontrados.length === 0) { setInfoBusqueda("Ninguna parcela coincide. Probá dejando vacía la sección o el grupo."); return; }
    setInfoBusqueda(`${encontrados.length} parcela(s) coinciden${encontrados.length > 40 ? " (se listan 40)" : ""}, resaltadas en naranja.`);
    const bounds = L.latLngBounds([]);
    for (const e of encontrados) bounds.extend((e.capa as unknown as L.Polygon).getBounds());
    map.fitBounds(bounds, { maxZoom: 18, padding: [30, 30] });
    if (encontrados.length === 1) elegirCandidato(encontrados[0]);
  };

  const buscarCalle = () => {
    const capa = callesRef.current, map = mapRef.current;
    const t = bCalle.trim().toLowerCase();
    if (!capa || !map || t.length < 3) { setInfoBusqueda("Escribí al menos 3 letras del nombre de la calle."); return; }
    const bounds = L.latLngBounds([]);
    let n = 0;
    capa.eachLayer(l => {
      const p = ((l as L.GeoJSON).feature as GeoJSON.Feature | undefined)?.properties as Record<string, unknown> | undefined;
      const ok = String(p?.CALLE ?? "").toLowerCase().includes(t);
      (l as L.Path).setStyle(ok ? { color: "#22d3ee", weight: 4, opacity: 0.9 } : { color: "#94a3b8", weight: 1, opacity: 0.35 });
      if (ok) { bounds.extend((l as unknown as L.Polyline).getBounds()); n++; }
    });
    if (n === 0) { setInfoBusqueda(`No hay calles que contengan "${bCalle}".`); return; }
    setInfoBusqueda(`Calle resaltada en celeste (${n} tramo/s).`);
    map.fitBounds(bounds, { maxZoom: 17, padding: [30, 30] });
  };

  const fila = (k: string, v: unknown) => v == null || v === "" ? null : (
    <div key={k} className="flex gap-2"><span className="text-muted-foreground w-24 flex-shrink-0">{k}</span><span className="text-foreground break-words min-w-0">{String(v)}</span></div>
  );
  const inp = "w-full px-2 py-1 text-[11px] rounded-md border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50";
  const sinDatos = !datos?.ubicacion && !datos?.ncp && Object.keys(planilla).length === 0;

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-2 sm:p-3" style={{ background: "rgba(0,0,0,0.7)" }}>
      <div className="w-full max-w-6xl h-[92vh] rounded-xl border border-border overflow-hidden flex flex-col" style={{ background: "hsl(220 16% 12%)" }}>
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
          <div>
            <div className="text-sm font-semibold text-foreground">Ubicar obra{datos?.legajo ? ` · legajo ${datos.legajo}` : ""}</div>
            <div className="text-[11px] text-muted-foreground">Pasá el mouse sobre una parcela para ver sección, grupo, manzana y parcela. Clic en una parcela toma su nomenclatura y su centro; clic fuera marca solo el punto.</div>
          </div>
          <button onClick={onCerrar} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>
        <div className="flex-1 flex min-h-0 flex-col md:flex-row">
          <aside className="md:w-72 max-h-[38vh] md:max-h-none overflow-y-auto border-b md:border-b-0 md:border-r border-border p-3 space-y-3 text-[11px]" data-testid="picker-datos">
            <div className="space-y-1">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Datos de la obra</div>
              {fila("Ubicación", datos?.ubicacion)}
              {fila("Dirección", datos?.direccion ?? planilla.direccion_de_obra)}
              {fila("Planilla", planilla.ubicacion_planilla !== datos?.ubicacion ? planilla.ubicacion_planilla : null)}
              {fila("Nomenclatura", datos?.ncp)}
              {partes && fila("Desglose", `Sec ${partes.sec} · Gr ${partes.gru} · Mz ${partes.manz} · Pc ${partes.parc}`)}
              {fila("Manzana (planilla)", planilla.manzana)}
              {fila("Parcela (planilla)", planilla.parcela)}
              {fila("Ex quinta", planilla.ex_quinta)}
              {fila("Concesión", planilla.concesion)}
              {fila("Partida munic.", planilla.partida_municipal)}
              {fila("Partida prov.", planilla.partida_provincial)}
              {fila("Plano mensura", planilla.plano_de_mensura)}
              {sinDatos && <div className="text-muted-foreground">Sin datos de ubicación cargados.</div>}
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Buscar parcela</div>
              <div className="grid grid-cols-4 gap-1.5">
                {([["Sec", bSec, setBSec], ["Grupo", bGru, setBGru], ["Mz", bManz, setBManz], ["Pc", bParc, setBParc]] as const).map(([l, v, set]) => (
                  <label key={l}><span className="block text-[9px] text-muted-foreground mb-0.5">{l}</span>
                    <input value={v} onChange={e => set(e.target.value)} onKeyDown={e => e.key === "Enter" && buscarParcelas()} className={inp} inputMode="numeric" /></label>
                ))}
              </div>
              <div className="text-[9px] text-muted-foreground">Dejá vacío lo que no sepas (por ejemplo, la sección si la planilla no la tiene).</div>
              <button onClick={buscarParcelas} disabled={cargando} className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-orange-400/40 text-orange-300 hover:bg-orange-400/10 disabled:opacity-50">
                <Search size={11} />Buscar y resaltar
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Buscar calle</div>
              <div className="flex gap-1.5">
                <input value={bCalle} onChange={e => setBCalle(e.target.value)} onKeyDown={e => e.key === "Enter" && buscarCalle()} placeholder="Ej.: Belgrano" className={inp} />
                <button onClick={buscarCalle} disabled={cargando} className="px-2 rounded-lg border border-cyan-400/40 text-cyan-300 hover:bg-cyan-400/10 disabled:opacity-50"><Search size={11} /></button>
              </div>
            </div>

            {infoBusqueda && <div className="text-muted-foreground">{infoBusqueda}</div>}
            {candidatos.length > 1 && (
              <div className="divide-y divide-border/40 rounded-lg border border-border/50">
                {candidatos.map(c => (
                  <button key={c.ncp} onClick={() => elegirCandidato(c)} className="w-full text-left px-2 py-1 hover:bg-card/60">
                    <div className="font-mono text-[10px] text-foreground">{c.ncp}</div>
                    <div className="text-[10px] text-muted-foreground">Sec {String(c.props.SEC)} · Gr {String(c.props.GRU)} · Mz {String(c.props.NMANZ)} · Pc {String(c.props.NPARC)}</div>
                  </button>
                ))}
              </div>
            )}
          </aside>
          <div className="relative flex-1 min-h-[40vh]">
            <div ref={divRef} className="absolute inset-0" data-testid="parcel-picker-map" />
            {cargando && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-2 text-xs px-3 py-1.5 rounded-lg bg-black/70 text-foreground">
                <Loader2 size={12} className="animate-spin" /> Cargando parcelas y calles…
              </div>
            )}
            {error && <div className="absolute top-3 left-3 z-[1000] text-xs px-3 py-1.5 rounded-lg bg-red-900/80 text-red-100">{error}</div>}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-border text-xs">
          <div className="text-muted-foreground min-w-0 truncate">
            {elegida
              ? <>Elegido: <span className="text-foreground font-mono">{elegida.ncp ?? "sin parcela"}</span> · {elegida.lat.toFixed(6)}, {elegida.lon.toFixed(6)}</>
              : "Ninguna selección todavía"}
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button onClick={onCerrar} className="px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:text-foreground">Cancelar</button>
            <button disabled={!elegida} onClick={() => elegida && onElegir(elegida)} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground disabled:opacity-50">
              Usar esta ubicación
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
