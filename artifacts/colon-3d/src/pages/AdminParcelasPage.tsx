import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowLeft, Download, FileUp, Loader2, ShieldAlert, AlertTriangle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { DARK_BASE } from "@/components/BaseMapSelector";
import {
  camposDe, capaActualizada, comparar, informeCSV, leerCapa, vinculos,
  type Cambio, type Comparacion, type FC, type TipoCambio,
} from "@/lib/parcelasActualizacion";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const COLOR: Record<TipoCambio, string> = { nueva: "#22c55e", baja: "#ef4444", geometria: "#f59e0b", datos: "#38bdf8", igual: "#64748b" };
const NOMBRE: Record<TipoCambio, string> = { nueva: "Nuevas", baja: "Bajas", geometria: "Cambió la forma", datos: "Cambiaron datos", igual: "Sin cambios" };

function descargar(nombre: string, contenido: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement("a"); a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function AdminParcelasPage() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const [actual, setActual] = useState<FC | null>(null);
  const [nueva, setNueva] = useState<FC | null>(null);
  const [proyeccion, setProyeccion] = useState("");
  const [archivo, setArchivo] = useState("");
  const [clave, setClave] = useState("NCP");
  const [parcial, setParcial] = useState(false);
  const [comp, setComp] = useState<Comparacion | null>(null);
  const [vinc, setVinc] = useState<Map<string, { titulares: number; obras: number }> | null>(null);
  const [vincError, setVincError] = useState(false);
  const [filtro, setFiltro] = useState<TipoCambio | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mapDiv = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const capaRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    setOcupado("Cargando la capa de parcelas publicada…");
    fetch(`${BASE}/data/Parcela.geojson?v=${Date.now()}`).then(r => r.json()).then(d => setActual(d)).catch(e => setError(String(e))).finally(() => setOcupado(null));
  }, [isAdmin]);

  useEffect(() => {
    if (!mapDiv.current || mapRef.current) return;
    const m = L.map(mapDiv.current, { preferCanvas: true }).setView([-32.2235, -58.1440], 14);
    L.tileLayer(DARK_BASE.url, { attribution: DARK_BASE.attribution, maxZoom: 20 }).addTo(m);
    mapRef.current = m; capaRef.current = L.layerGroup().addTo(m);
  });

  const camposNuevos = useMemo(() => (nueva ? camposDe(nueva) : []), [nueva]);

  async function elegir(files: FileList | null) {
    if (!files?.length) return;
    setError(null); setComp(null); setVinc(null); setOcupado("Leyendo el archivo…");
    try {
      const { fc, proyeccion } = await leerCapa(Array.from(files));
      setNueva(fc); setProyeccion(proyeccion); setArchivo(Array.from(files).map(f => f.name).join(", "));
      const campos = camposDe(fc);
      setClave(campos.find(c => c.toUpperCase() === "NCP") ?? campos.find(c => /NOMENC|NCP/i.test(c)) ?? campos[0] ?? "");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(null); }
  }

  async function compararAhora() {
    if (!actual || !nueva || !clave) return;
    setOcupado("Comparando parcela por parcela…"); setError(null);
    await new Promise(r => setTimeout(r, 30));
    try {
      const c = comparar(actual, nueva, "NCP", clave, parcial, proyeccion);
      setComp(c);
      const afectadas = c.cambios.filter(x => x.tipo === "baja" || x.tipo === "geometria").map(x => x.clave);
      if (afectadas.length) {
        setOcupado("Revisando titulares y obras vinculados…");
        const v = await vinculos(afectadas);
        setVinc(v); setVincError(v === null);
      }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(null); }
  }

  const lista = useMemo(() => {
    if (!comp) return [];
    const q = busca.trim().toUpperCase();
    return comp.cambios.filter(c => c.tipo !== "igual" && (filtro === "todos" || c.tipo === filtro) && (!q || c.clave.includes(q)));
  }, [comp, filtro, busca]);

  useEffect(() => {
    const g = capaRef.current; if (!g) return;
    g.clearLayers();
    if (!comp) return;
    const dibujar = (c: Cambio) => {
      const color = COLOR[c.tipo];
      if (c.antes && (c.tipo === "baja" || c.tipo === "geometria"))
        L.geoJSON(c.antes, { style: { color: c.tipo === "baja" ? color : "#e5e7eb", weight: 1.2, dashArray: c.tipo === "geometria" ? "4 3" : undefined, fillOpacity: c.tipo === "baja" ? 0.35 : 0 } })
          .bindTooltip(`${c.clave} · ${c.detalle}`).addTo(g);
      if (c.despues && c.tipo !== "baja")
        L.geoJSON(c.despues, { style: { color, weight: 1.4, fillColor: color, fillOpacity: 0.35 } }).bindTooltip(`${c.clave} · ${c.detalle}`).addTo(g);
    };
    lista.slice(0, 4000).forEach(dibujar);
  }, [comp, lista]);

  function verEnMapa(c: Cambio) {
    const f = c.despues ?? c.antes; if (!f || !mapRef.current) return;
    const b = L.geoJSON(f).getBounds(); if (b.isValid()) mapRef.current.fitBounds(b, { maxZoom: 19, padding: [40, 40] });
  }

  const vinculadas = useMemo(() => {
    if (!vinc || !comp) return [];
    return comp.cambios.filter(c => c.tipo === "baja" && ((vinc.get(c.clave)?.titulares ?? 0) + (vinc.get(c.clave)?.obras ?? 0)) > 0);
  }, [vinc, comp]);

  if (authLoading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground text-sm"><Loader2 className="animate-spin mr-2" size={16} />Verificando sesión…</div>;
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "hsl(220 16% 9%)" }}>
        <div className="max-w-sm text-center space-y-3">
          <ShieldAlert className="mx-auto text-amber-400" size={28} />
          <div className="text-sm text-foreground font-semibold">Acceso restringido</div>
          <div className="text-xs text-muted-foreground">La actualización de parcelas es solo para el administrador.</div>
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-primary"><ArrowLeft size={12} />Volver al visor</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-foreground flex flex-col" style={{ background: "hsl(220 16% 9%)" }}>
      <header className="flex items-center gap-3 px-4 py-2.5 border-b border-border" style={{ background: "hsl(220 16% 12%)" }}>
        <Link href="/" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft size={14} />Visor</Link>
        <div className="text-sm font-semibold">Actualizar parcelas</div>
        <div className="text-[11px] text-muted-foreground hidden md:block">
          {actual ? `Capa publicada: ${actual.features.length.toLocaleString("es-AR")} parcelas` : ""}
        </div>
      </header>

      <div className="flex-1 grid lg:grid-cols-[420px_1fr] min-h-0">
        <aside className="border-r border-border overflow-y-auto p-4 space-y-4 text-xs" style={{ maxHeight: "calc(100vh - 45px)" }}>
          <section className="space-y-2">
            <div className="font-semibold text-sm">1. Archivo del catastro</div>
            <label className="flex items-center justify-center gap-2 px-3 py-4 rounded-lg border border-dashed border-border hover:border-primary cursor-pointer text-muted-foreground" data-testid="parcelas-archivo">
              <FileUp size={14} />{archivo || "Elegir .zip, o .shp + .dbf (+ .prj), o .geojson"}
              <input type="file" multiple accept=".zip,.shp,.dbf,.prj,.cpg,.shx,.geojson,.json" className="hidden" onChange={e => void elegir(e.target.files)} />
            </label>
            {nueva && <div className="text-muted-foreground">{nueva.features.length.toLocaleString("es-AR")} polígonos · proyección: {proyeccion}</div>}
          </section>

          {nueva && (
            <section className="space-y-2">
              <div className="font-semibold text-sm">2. Cómo comparar</div>
              <label className="block">
                <span className="text-muted-foreground">Campo con la nomenclatura en el archivo nuevo</span>
                <select value={clave} onChange={e => setClave(e.target.value)} className="mt-1 w-full bg-background border border-border rounded px-2 py-1.5">
                  {camposNuevos.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" checked={!parcial} onChange={() => setParcial(false)} className="mt-0.5" />
                <span><b>El archivo cubre toda la ciudad.</b> Las parcelas que no trae se dan de baja.</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" checked={parcial} onChange={() => setParcial(true)} className="mt-0.5" />
                <span><b>Es un sector o algunas parcelas.</b> Solo se reemplazan y agregan las que trae; el resto queda igual.</span>
              </label>
              <button onClick={() => void compararAhora()} disabled={!actual || !!ocupado} className="w-full px-3 py-2 rounded-lg bg-primary text-primary-foreground font-semibold disabled:opacity-50" data-testid="parcelas-comparar">
                Comparar con la capa publicada
              </button>
            </section>
          )}

          {ocupado && <div className="flex items-center gap-2 text-muted-foreground"><Loader2 size={12} className="animate-spin" />{ocupado}</div>}
          {error && <div className="text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</div>}

          {comp && (
            <section className="space-y-3" data-testid="parcelas-resumen">
              <div className="font-semibold text-sm">3. Diferencias</div>
              <div className="grid grid-cols-2 gap-2">
                {(["nueva", "baja", "geometria", "datos", "igual"] as TipoCambio[]).map(t => (
                  <button key={t} onClick={() => setFiltro(filtro === t ? "todos" : t)} disabled={t === "igual"}
                    className={`text-left rounded-lg border px-3 py-2 ${filtro === t ? "border-white/40 bg-white/5" : "border-border"}`}>
                    <div className="flex items-center gap-1.5 text-muted-foreground"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: COLOR[t] }} />{NOMBRE[t]}</div>
                    <div className="text-lg font-semibold tabular-nums">{comp.conteo[t].toLocaleString("es-AR")}</div>
                  </button>
                ))}
              </div>
              {!parcial && actual && comp.conteo.baja > 0.3 * actual.features.length && (
                <div className="flex gap-2 text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>Se darían de baja {comp.conteo.baja.toLocaleString("es-AR")} parcelas ({Math.round(100 * comp.conteo.baja / actual.features.length)} % de la capa). Si el archivo es solo un sector, elegí "Es un sector o algunas parcelas" y volvé a comparar.</span>
                </div>
              )}
              {(comp.sinClave > 0 || comp.clavesRepetidas.length > 0) && (
                <div className="flex gap-2 text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{comp.sinClave > 0 && `${comp.sinClave} polígonos sin nomenclatura (no se usan). `}{comp.clavesRepetidas.length > 0 && `${comp.clavesRepetidas.length} nomenclaturas repetidas: se usa la última (${comp.clavesRepetidas.slice(0, 5).join(", ")}…).`}</span>
                </div>
              )}
              {comp.camposSensibles.length > 0 && (
                <div className="text-sky-200 bg-sky-500/10 border border-sky-500/20 rounded-lg px-3 py-2">
                  Campos con datos de personas que no se publican: {comp.camposSensibles.join(", ")}. Los titulares se cargan aparte, en la base privada.
                </div>
              )}
              {(comp.camposSoloNuevos.length > 0 || comp.camposSoloActuales.length > 0) && (
                <div className="text-muted-foreground">
                  {comp.camposSoloNuevos.length > 0 && <div>Campos nuevos: {comp.camposSoloNuevos.join(", ")}</div>}
                  {comp.camposSoloActuales.length > 0 && <div>Campos que el archivo no trae (se conservan los actuales): {comp.camposSoloActuales.join(", ")}</div>}
                </div>
              )}
              {vincError && <div className="text-amber-300">No se pudo revisar titulares y obras: falta correr supabase/13_parcelas_vinculos.sql.</div>}
              {vinculadas.length > 0 && (
                <div className="text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                  {vinculadas.length} parcelas que se darían de baja tienen titulares u obras guardados. Si cambiaron de nomenclatura (subdivisión o unificación), esos datos hay que pasarlos a la nueva antes de publicar. Están en el informe.
                </div>
              )}

              <div className="flex gap-2">
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nomenclatura" className="flex-1 bg-background border border-border rounded px-2 py-1.5" />
              </div>
              <div className="max-h-[360px] overflow-y-auto divide-y divide-border/60 border border-border rounded-lg">
                {lista.slice(0, 500).map(c => {
                  const v = vinc?.get(c.clave);
                  return (
                    <button key={c.tipo + c.clave} onClick={() => verEnMapa(c)} className="w-full text-left px-3 py-2 hover:bg-white/5">
                      <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-sm" style={{ background: COLOR[c.tipo] }} /><span className="font-mono">{c.clave}</span>
                        {v && (v.titulares > 0 || v.obras > 0) && <span className="ml-auto text-[10px] text-amber-300">{v.titulares ? `${v.titulares} titular` : ""}{v.titulares && v.obras ? " · " : ""}{v.obras ? `${v.obras} obra${v.obras > 1 ? "s" : ""}` : ""}</span>}
                      </div>
                      <div className="text-muted-foreground mt-0.5">{c.detalle}</div>
                    </button>
                  );
                })}
                {lista.length > 500 && <div className="px-3 py-2 text-muted-foreground">… y {lista.length - 500} más (están en el informe)</div>}
                {lista.length === 0 && <div className="px-3 py-2 text-muted-foreground">Sin diferencias para mostrar.</div>}
              </div>

              <div className="font-semibold text-sm pt-2">4. Descargar y publicar</div>
              <button onClick={() => descargar(`informe_parcelas_${new Date().toISOString().slice(0, 10)}.csv`, informeCSV(comp, vinc ?? new Map()), "text/csv")} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-border hover:bg-white/5">
                <Download size={12} />Informe de cambios (CSV)
              </button>
              <button onClick={() => actual && descargar("Parcela.geojson", JSON.stringify(capaActualizada(actual, comp, "NCP", clave, parcial)), "application/geo+json")} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-primary text-primary hover:bg-primary/10" data-testid="parcelas-descargar">
                <Download size={12} />Capa actualizada (Parcela.geojson)
              </button>
              <p className="text-muted-foreground leading-relaxed">
                La capa publicada no cambia hasta que se reemplaza el archivo del visor. Guardá la capa actualizada y pasala para publicarla:
                queda la versión anterior en el historial y se recalculan las capas que dependen de las parcelas (categorías de la tasa, Zona 1, sectores de arbolado, inundación).
              </p>
            </section>
          )}
        </aside>
        <div className="relative min-h-[60vh]">
          <div ref={mapDiv} className="absolute inset-0" />
          {comp && (
            <div className="absolute bottom-3 left-3 z-[500] rounded-lg border border-border px-3 py-2 text-[11px] space-y-1" style={{ background: "hsl(220 16% 12% / 0.92)" }}>
              {(["nueva", "baja", "geometria", "datos"] as TipoCambio[]).map(t => <div key={t} className="flex items-center gap-2"><span className="w-3 h-2 rounded-sm" style={{ background: COLOR[t] }} />{NOMBRE[t]}</div>)}
              <div className="flex items-center gap-2 text-muted-foreground"><span className="w-3 border-t border-dashed border-gray-300" />forma anterior</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
