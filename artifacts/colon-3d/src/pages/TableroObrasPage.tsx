import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ArrowLeft, RefreshCw, ShieldAlert, Loader2, ClipboardPen, Table2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { DARK_BASE } from "@/components/BaseMapSelector";
import { cantidadDuplicados, obrasMapa, tableroObras, type Tablero } from "@/lib/obrasAdmin";

// Paleta de datos (modo oscuro, validada): azul, naranja, aqua.
const C1 = "#338ced";
const C2 = "#e76624";
const C3 = "#00a888";
const TXT2 = "#9ca3af";
const GRID = "rgba(148,163,184,0.12)";

const PERIODOS = [
  { id: "antes", nombre: "Hasta 2009", color: C1, test: (a: number) => a <= 2009 },
  { id: "decada", nombre: "2010–2019", color: C2, test: (a: number) => a >= 2010 && a <= 2019 },
  { id: "recientes", nombre: "2020 en adelante", color: C3, test: (a: number) => a >= 2020 },
];

const fmt = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("es-AR"));
const pct = (a?: number | null, b?: number | null) => (a == null || !b ? "" : `${Math.round((100 * a) / b)} %`);

const ETIQUETAS_CALIDAD: Record<string, string> = {
  sin_fecha: "Sin fecha de visado",
  fecha_dudosa: "Fecha fuera de rango",
  sin_legajo: "Sin número de legajo",
  sin_ncp: "Sin nomenclatura",
  ncp_no_encontrada: "Nomenclatura sin titular en el catastro",
  sin_m2: "Sin superficie declarada",
  m2_mayor_5000: "Superficie mayor a 5.000 m²",
};

function Kpi({ titulo, valor, detalle, href }: { titulo: string; valor: string; detalle?: string; href?: string }) {
  const cuerpo = (
    <div className="rounded-xl border border-border/70 bg-card/40 px-4 py-3 h-full hover:border-border transition-colors">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{titulo}</div>
      <div className="text-2xl font-semibold text-foreground mt-0.5 tabular-nums">{valor}</div>
      {detalle && <div className="text-[11px] text-muted-foreground mt-0.5">{detalle}</div>}
    </div>
  );
  return href ? <Link href={href}>{cuerpo}</Link> : cuerpo;
}

function Panel({ titulo, children, accion }: { titulo: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border/70 bg-card/30 p-4">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold text-foreground">{titulo}</h2>
        <div className="flex-1" />
        {accion}
      </div>
      {children}
    </section>
  );
}

function TooltipCaja({ active, payload, label, unidad }: { active?: boolean; payload?: { value: number }[]; label?: string | number; unidad: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-[hsl(220_16%_10%)] px-2.5 py-1.5 text-[11px] shadow-xl">
      <div className="text-muted-foreground">{label}</div>
      <div className="text-foreground font-semibold tabular-nums">{fmt(payload[0].value)} {unidad}</div>
    </div>
  );
}

/** Mapa de obras por período (datos en vivo de Supabase). */
function MapaObras({ periodosVisibles }: { periodosVisibles: Set<string> }) {
  const divRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const capasRef = useRef<Record<string, L.LayerGroup>>({});
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");

  useEffect(() => {
    if (!divRef.current) return;
    const map = L.map(divRef.current, { preferCanvas: true, zoomControl: true }).setView([-32.2205, -58.1435], 13);
    mapRef.current = map;
    const nativo = (DARK_BASE as { maxNativeZoom?: number }).maxNativeZoom ?? 16;
    L.tileLayer(DARK_BASE.url, { maxZoom: 19, maxNativeZoom: nativo, attribution: DARK_BASE.attribution }).addTo(map);
    const renderer = L.canvas({ padding: 0.3 });
    let vivo = true;
    obrasMapa().then(fc => {
      if (!vivo) return;
      if (!fc) { setEstado("error"); return; }
      const grupos: Record<string, L.LayerGroup> = Object.fromEntries(PERIODOS.map(p => [p.id, L.layerGroup()]));
      for (const f of fc.features) {
        const c = (f.geometry as GeoJSON.Point | null)?.coordinates;
        if (!c) continue;
        const p = (f.properties ?? {}) as Record<string, unknown>;
        const anio = Number(p.ano ?? String(p.fecha_de_visado ?? "").slice(0, 4));
        const per = Number.isFinite(anio) && anio > 1900 ? PERIODOS.find(x => x.test(anio)) : undefined;
        if (!per) continue;
        const m = L.circleMarker([c[1], c[0]], {
          renderer, radius: 3, weight: 0.5, color: "hsl(220 16% 9%)", fillColor: per.color, fillOpacity: 0.8,
        });
        m.bindTooltip(`Legajo ${p.legajo_canonico ?? "s/n"} · ${anio}<br>${String(p.destino_uso ?? "").replace(/[<>]/g, "")}`, { direction: "top" });
        grupos[per.id].addLayer(m);
      }
      capasRef.current = grupos;
      for (const p of PERIODOS) grupos[p.id].addTo(map);
      map.setView([-32.2215, -58.1465], 14);
      setEstado("listo");
    }).catch(() => vivo && setEstado("error"));
    setTimeout(() => map.invalidateSize(), 60);
    return () => { vivo = false; map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const p of PERIODOS) {
      const g = capasRef.current[p.id];
      if (!g) continue;
      if (periodosVisibles.has(p.id)) { if (!map.hasLayer(g)) g.addTo(map); } else if (map.hasLayer(g)) map.removeLayer(g);
    }
  }, [periodosVisibles, estado]);

  return (
    <div className="relative h-[360px] rounded-lg overflow-hidden border border-border/50">
      <div ref={divRef} className="absolute inset-0" />
      {estado === "cargando" && <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[1000] text-[11px] px-2 py-1 rounded bg-black/70 flex items-center gap-1.5"><Loader2 size={11} className="animate-spin" />Cargando obras…</div>}
      {estado === "error" && <div className="absolute top-2 left-2 z-[1000] text-[11px] px-2 py-1 rounded bg-red-900/80">No se pudo cargar la capa de obras.</div>}
    </div>
  );
}

export default function TableroObrasPage() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const puedeVer = isAdmin || user?.role === "agente";
  const [datos, setDatos] = useState<Tablero | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [metrica, setMetrica] = useState<"obras" | "m2" | "m2_relevado">("obras");
  const [verTabla, setVerTabla] = useState(false);
  const [duplicados, setDuplicados] = useState<number | null>(null);
  const [periodos, setPeriodos] = useState<Set<string>>(() => new Set(PERIODOS.map(p => p.id)));

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [d, n] = await Promise.all([tableroObras(), cantidadDuplicados()]);
      setDatos(d); setDuplicados(n);
    }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setCargando(false); }
  }, []);
  useEffect(() => { if (puedeVer) void cargar(); }, [puedeVer, cargar]);

  const t = datos?.totales ?? {};
  const porAnio = useMemo(() => datos?.por_anio ?? [], [datos]);
  const maxDestino = Math.max(1, ...(datos?.por_destino ?? []).map(d => d.obras));

  if (authLoading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground text-sm"><Loader2 className="animate-spin mr-2" size={16} />Verificando sesión…</div>;
  if (!puedeVer) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "hsl(220 16% 9%)" }}>
        <div className="max-w-sm text-center space-y-3">
          <ShieldAlert className="mx-auto text-amber-400" size={28} />
          <div className="text-sm text-foreground font-semibold">Acceso restringido</div>
          <div className="text-xs text-muted-foreground">El tablero es para el administrador y los agentes municipales.</div>
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-primary"><ArrowLeft size={12} />Volver al visor</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-foreground" style={{ background: "hsl(220 16% 9%)" }}>
      <header className="sticky top-0 z-[1100] flex items-center gap-3 px-4 py-2.5 border-b border-border" style={{ background: "hsl(220 16% 12%)" }}>
        <Link href="/" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft size={14} />Visor</Link>
        <div className="text-sm font-semibold">Tablero de obras</div>
        <div className="text-[11px] text-muted-foreground hidden sm:block">
          {datos ? `Datos en vivo · ${new Date(datos.actualizado).toLocaleString("es-AR")}` : ""}
        </div>
        <div className="flex-1" />
        <Link href="/admin/obras" className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground">
          <ClipboardPen size={12} />{isAdmin ? "Gestión de obras" : "Consulta de obras"}
        </Link>
        <button onClick={() => void cargar()} disabled={cargando} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground disabled:opacity-50">
          <RefreshCw size={12} className={cargando ? "animate-spin" : ""} />Actualizar
        </button>
      </header>

      <main className="p-4 space-y-4 max-w-7xl mx-auto">
        {error && <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</div>}
        {!datos && !error && <div className="text-xs text-muted-foreground flex items-center gap-2"><Loader2 size={12} className="animate-spin" />Cargando tablero…</div>}

        {datos && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3" data-testid="tablero-kpis">
              <Kpi titulo="Obras registradas" valor={fmt(t.obras)} detalle={t.anio_min ? `${t.anio_min}–${t.anio_max}` : undefined} />
              <Kpi titulo="Ubicadas en el mapa" valor={fmt(t.con_punto)} detalle={pct(t.con_punto, t.obras)} />
              <Kpi titulo="Sin ubicar" valor={fmt(t.sin_punto)} detalle="Abrir para ubicarlas" href="/admin/obras?q=sin%20ubicar" />
              <Kpi titulo="Nomenclatura en catastro" valor={fmt(t.ncp_en_catastro)} detalle={`${pct(t.ncp_en_catastro, t.con_ncp)} de las que tienen nomenclatura`} />
              <Kpi titulo="Superficie nueva" valor={`${fmt(t.m2_a_construir)} m²`} detalle="m² a construir declarados" />
              <Kpi titulo="Superficie relevada" valor={`${fmt(t.m2_relevado)} m²`} detalle="existente sin antecedente, regularizada" />
              <Kpi titulo="Con antecedente" valor={`${fmt(t.m2_antecedente)} m²`} detalle="ya aprobada antes: no se suma" />
              <Kpi titulo="En trámite" valor={fmt(t.en_tramite)} detalle="observados, sin visar" href="/admin/obras?q=en%20tramite" />
              <Kpi titulo="Varias parcelas" valor={fmt(t.multi_parcela)} detalle={`${fmt(t.parcelas)} parcelas en total`} />
              <Kpi titulo="Posibles duplicados" valor={duplicados == null ? "—" : fmt(duplicados)} detalle="Grupos para revisar" href="/admin/obras?vista=duplicados" />
              <Kpi titulo="Cargadas en el visor" valor={fmt(t.cargadas_visor)} detalle={isAdmin && datos.borradas ? `${datos.borradas} borrada(s) con respaldo` : undefined} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <Panel
                  titulo={metrica === "obras" ? "Obras visadas por año" : metrica === "m2" ? "Superficie nueva (a construir) por año, m²" : "Superficie relevada por año, m²"}
                  accion={
                    <div className="flex items-center gap-1 text-[11px]">
                      {(["obras", "m2", "m2_relevado"] as const).map(m => (
                        <button key={m} onClick={() => setMetrica(m)} className={`px-2 py-1 rounded-md border ${metrica === m ? "border-primary/50 text-foreground bg-primary/10" : "border-border text-muted-foreground"}`}>
                          {m === "obras" ? "Obras" : m === "m2" ? "m² nuevos" : "m² relevados"}
                        </button>
                      ))}
                      <button onClick={() => setVerTabla(v => !v)} title="Ver como tabla" className={`ml-1 p-1 rounded-md border ${verTabla ? "border-primary/50 text-foreground" : "border-border text-muted-foreground"}`}><Table2 size={12} /></button>
                    </div>
                  }
                >
                  {verTabla ? (
                    <div className="max-h-[260px] overflow-y-auto text-[11px]">
                      <table className="w-full tabular-nums">
                        <thead className="text-muted-foreground"><tr><th className="text-left font-normal py-1">Año</th><th className="text-right font-normal">Obras</th><th className="text-right font-normal">m² a construir</th><th className="text-right font-normal">m² relevados</th><th className="text-right font-normal">m² con antecedente</th></tr></thead>
                        <tbody>{porAnio.map(r => <tr key={r.anio} className="border-t border-border/40"><td className="py-1">{r.anio}</td><td className="text-right">{fmt(r.obras)}</td><td className="text-right">{fmt(r.m2)}</td><td className="text-right">{fmt(r.m2_relevado)}</td><td className="text-right">{fmt(r.m2_antecedente)}</td></tr>)}</tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={porAnio} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                          <CartesianGrid vertical={false} stroke={GRID} />
                          <XAxis dataKey="anio" tick={{ fill: TXT2, fontSize: 10 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={14} />
                          <YAxis tick={{ fill: TXT2, fontSize: 10 }} tickLine={false} axisLine={false} width={48} tickFormatter={v => Number(v).toLocaleString("es-AR")} />
                          <Tooltip cursor={{ fill: "rgba(148,163,184,0.08)" }} content={<TooltipCaja unidad={metrica === "obras" ? "obras" : "m²"} />} />
                          <Bar dataKey={metrica} fill={metrica === "obras" ? C1 : metrica === "m2" ? C3 : C2} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Panel>
              </div>
              <Panel titulo="Destino de las obras">
                <div className="space-y-1.5">
                  {datos.por_destino.map(d => (
                    <div key={d.nombre} className="text-[11px]" title={`${fmt(d.obras)} obras · ${fmt(d.m2)} m²`}>
                      <div className="flex justify-between gap-2"><span className="truncate capitalize">{d.nombre}</span><span className="tabular-nums text-muted-foreground">{fmt(d.obras)}</span></div>
                      <div className="h-1.5 rounded-full bg-border/30 mt-0.5"><div className="h-full rounded-full" style={{ width: `${(100 * d.obras) / maxDestino}%`, background: C1 }} /></div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            <Panel
              titulo="Obras en el mapa por período de visado"
              accion={
                <div className="flex flex-wrap gap-1.5">
                  {PERIODOS.map(p => {
                    const on = periodos.has(p.id);
                    return (
                      <button key={p.id} onClick={() => setPeriodos(s => { const n = new Set(s); if (on) n.delete(p.id); else n.add(p.id); return n; })}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] ${on ? "border-border text-foreground" : "border-border/40 text-muted-foreground opacity-60"}`}>
                        <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} />{p.nombre}
                      </button>
                    );
                  })}
                </div>
              }
            >
              <MapaObras periodosVisibles={periodos} />
            </Panel>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Panel titulo="Por zona">
                <table className="w-full text-[11px] tabular-nums">
                  <thead className="text-muted-foreground"><tr><th className="text-left font-normal pb-1">Zona</th><th className="text-right font-normal">Obras</th><th className="text-right font-normal">m²</th></tr></thead>
                  <tbody>{datos.por_zona.map(z => <tr key={z.nombre} className="border-t border-border/40"><td className="py-1 pr-2 truncate max-w-[180px]">{z.nombre}</td><td className="text-right">{fmt(z.obras)}</td><td className="text-right">{fmt(z.m2)}</td></tr>)}</tbody>
                </table>
              </Panel>
              <Panel titulo="Calidad de los datos">
                <div className="space-y-1 text-[11px]">
                  {Object.entries(datos.calidad).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 border-b border-border/30 py-1">
                      <span className="text-muted-foreground">{ETIQUETAS_CALIDAD[k] ?? k}</span>
                      <span className={`tabular-nums ${v > 0 ? "text-amber-300" : "text-foreground"}`}>{fmt(v)}</span>
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel titulo="Origen de los datos">
                <table className="w-full text-[11px] tabular-nums">
                  <thead className="text-muted-foreground"><tr><th className="text-left font-normal pb-1">Fuente</th><th className="text-right font-normal">Obras</th><th className="text-right font-normal">Sin punto</th></tr></thead>
                  <tbody>{datos.por_origen.map(o => <tr key={o.nombre} className="border-t border-border/40"><td className="py-1 pr-2">{o.nombre}</td><td className="text-right">{fmt(o.obras)}</td><td className={`text-right ${o.sin_punto ? "text-amber-300" : ""}`}>{fmt(o.sin_punto)}</td></tr>)}</tbody>
                </table>
              </Panel>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Panel titulo={`Obras sin ubicar (más recientes, ${datos.sin_ubicar.length})`}>
                <div className="max-h-[300px] overflow-y-auto divide-y divide-border/40 text-[11px]">
                  {datos.sin_ubicar.length === 0 && <div className="text-muted-foreground">Todas las obras tienen punto en el mapa.</div>}
                  {datos.sin_ubicar.map(o => (
                    <Link key={o.id} href={`/admin/obras?q=${encodeURIComponent(o.id)}`} className="flex gap-2 py-1.5 hover:bg-card/50 px-1 rounded">
                      <span className="w-20 flex-shrink-0">{o.legajo ? `Leg. ${o.legajo}` : "s/n"} · {o.anio ?? "—"}</span>
                      <span className="truncate text-muted-foreground">{o.ubicacion || o.ncp || "sin datos"}</span>
                    </Link>
                  ))}
                </div>
              </Panel>
              <Panel titulo="Últimos cambios">
                <div className="max-h-[300px] overflow-y-auto divide-y divide-border/40 text-[11px]">
                  {datos.ultimos_cambios.length === 0 && <div className="text-muted-foreground">Todavía no hay cambios registrados.</div>}
                  {datos.ultimos_cambios.map((c, i) => (
                    <Link key={i} href={`/admin/obras?q=${encodeURIComponent(c.obra_id)}`} className="block py-1.5 hover:bg-card/50 px-1 rounded">
                      <span className="text-muted-foreground">{new Date(c.fecha).toLocaleString("es-AR")} · {c.usuario}</span>
                      <div>Legajo {c.legajo ?? "s/n"} — {c.campo}{c.motivo ? <span className="text-muted-foreground"> ({c.motivo})</span> : null}</div>
                    </Link>
                  ))}
                </div>
              </Panel>
            </div>

            {isAdmin && datos.consultas && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <Panel titulo="Consultas de datos personales por usuario (30 días)">
                  <table className="w-full text-[11px] tabular-nums">
                    <thead className="text-muted-foreground"><tr><th className="text-left font-normal pb-1">Usuario</th><th className="text-right font-normal">Consultas</th><th className="text-right font-normal">Última</th></tr></thead>
                    <tbody>{(datos.consultas_por_usuario ?? []).map(u => <tr key={u.email} className="border-t border-border/40"><td className="py-1">{u.email}</td><td className="text-right">{fmt(u.consultas)}</td><td className="text-right text-muted-foreground">{new Date(u.ultima).toLocaleDateString("es-AR")}</td></tr>)}</tbody>
                  </table>
                </Panel>
                <Panel titulo="Últimas consultas de titulares y obras">
                  <div className="max-h-[260px] overflow-y-auto divide-y divide-border/40 text-[11px]">
                    {datos.consultas.length === 0 && <div className="text-muted-foreground">Sin consultas registradas.</div>}
                    {datos.consultas.map((c, i) => (
                      <div key={i} className="py-1.5">
                        <span className="text-muted-foreground">{new Date(c.fecha).toLocaleString("es-AR")} · {c.email}</span>
                        <div>{c.tipo === "titular_parcela" ? "Titular" : c.tipo === "obras_de_parcela" ? "Obras" : c.tipo} · <span className="font-mono">{c.clave}</span></div>
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
