import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  ArrowLeft, Search, Plus, Save, Trash2, MapPin, History, ShieldAlert, Loader2, Lock, X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import ParcelPickerMap from "@/components/ParcelPickerMap";
import DuplicadosPanel from "@/components/DuplicadosPanel";
import BalanceSuperficies from "@/components/BalanceSuperficies";
import {
  OBRA_FORM_VACIA, borrarObra, buscarObras, filaAForm, guardarObra, historialObra, parcelaParaSelector, ubicarParcela,
  type CambioObra, type ObraFila, type ObraForm, type ParcelaObra,
} from "@/lib/obrasAdmin";

const CAMPOS: { key: keyof ObraForm; label: string; tipo?: "date" | "num"; ancho?: "full"; ayuda?: string }[] = [
  { key: "legajo", label: "Legajo" },
  { key: "expediente", label: "Expediente" },
  { key: "fecha_visado", label: "Fecha de visado", tipo: "date" },
  { key: "tipo", label: "Tipo de obra", ayuda: "Ej.: A construir, Ampliación, Relevamiento" },
  { key: "destino_uso", label: "Destino / uso", ayuda: "Ej.: Vivienda unifamiliar" },
  { key: "zonificacion", label: "Zona" },
  { key: "propietario", label: "Propietario", ancho: "full" },
  { key: "profesional", label: "Profesional" },
  { key: "constructor", label: "Constructor" },
  { key: "ubicacion", label: "Ubicación (como figura en el legajo)", ancho: "full" },
  { key: "direccion_obra", label: "Dirección de obra", ancho: "full" },
  { key: "m2_a_construir", label: "m² a construir", tipo: "num" },
  { key: "m2_relevado", label: "m² relevados", tipo: "num" },
  { key: "m2_total", label: "m² total", tipo: "num", ayuda: "Incluye antecedentes" },
];

const NOMBRES_CAMPO: Record<string, string> = {
  legajo_canonico: "Legajo", expediente: "Expediente", fecha_visado: "Fecha de visado", tipo: "Tipo",
  destino_uso: "Destino", propietario: "Propietario", profesional_proyecto: "Profesional",
  constructor: "Constructor", raw_ubicacion: "Ubicación", direccion_obra: "Dirección de obra",
  ncp_formatted: "Nomenclatura", zonificacion: "Zona", m2_a_construir: "m² a construir",
  m2_relevado: "m² relevados", m2_total: "m² total", lon: "Longitud", lat: "Latitud",
};

const inputCls =
  "w-full px-2.5 py-1.5 text-xs rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50 disabled:opacity-70";

function fmtM2(v: number | null) {
  return v == null ? "" : `${Number(v).toLocaleString("es-AR", { maximumFractionDigits: 2 })} m²`;
}

export default function AdminObrasPage() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const puedeVer = isAdmin || user?.role === "agente";

  const [q, setQ] = useState("");
  const [lista, setLista] = useState<ObraFila[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [errLista, setErrLista] = useState<string | null>(null);

  const [seleccion, setSeleccion] = useState<ObraFila | null>(null);
  const [nueva, setNueva] = useState(false);
  const [form, setForm] = useState<ObraForm>(OBRA_FORM_VACIA);
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [historial, setHistorial] = useState<CambioObra[] | null>(null);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const [parcelaAUbicar, setParcelaAUbicar] = useState<ParcelaObra | null>(null);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [vista, setVista] = useState<"lista" | "duplicados">(
    () => (new URLSearchParams(window.location.search).get("vista") === "duplicados" ? "duplicados" : "lista"));

  const buscar = useCallback(async (texto: string) => {
    setBuscando(true);
    setErrLista(null);
    try {
      setLista(await buscarObras(texto.trim(), 150));
    } catch (e) {
      setErrLista(e instanceof Error ? e.message : String(e));
    } finally {
      setBuscando(false);
    }
  }, []);

  useEffect(() => {
    if (!puedeVer) return;
    const inicial = new URLSearchParams(window.location.search).get("q") ?? "";
    setQ(inicial);
    void buscar(inicial);
  }, [puedeVer, buscar]);

  // Enlace directo a una obra (?q=<id> desde el tablero): abrirla.
  useEffect(() => {
    const inicial = new URLSearchParams(window.location.search).get("q") ?? "";
    if (/^[0-9a-f-]{36}$/i.test(inicial) && lista.length === 1 && lista[0].id === inicial && !seleccion && !nueva) {
      setSeleccion(lista[0]); setForm(filaAForm(lista[0]));
    }
  }, [lista, seleccion, nueva]);

  const abrir = (o: ObraFila) => {
    setSeleccion(o);
    setNueva(false);
    setForm(filaAForm(o));
    setMotivo("");
    setMsg(null);
    setHistorial(null);
    setConfirmarBorrado(false);
  };

  const abrirNueva = () => {
    setSeleccion(null);
    setNueva(true);
    setForm(OBRA_FORM_VACIA);
    setMotivo("");
    setMsg(null);
    setHistorial(null);
    setConfirmarBorrado(false);
  };

  const abrirPorId = async (id: string) => {
    try {
      const r = await buscarObras(id, 1);
      setLista(r);
      if (r[0]) abrir(r[0]);
    } catch { /* la lista muestra el error */ }
  };

  const cerrar = () => { setSeleccion(null); setNueva(false); setMsg(null); setHistorial(null); };

  const cambios = useMemo(() => {
    if (nueva) return Object.values(form).some(v => v.trim() !== "");
    if (!seleccion) return false;
    const base = filaAForm(seleccion);
    return (Object.keys(form) as (keyof ObraForm)[]).some(k => form[k].trim() !== base[k].trim());
  }, [form, seleccion, nueva]);

  const guardar = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!isAdmin || guardando) return;
    if (nueva && !form.legajo.trim() && !form.expediente.trim() && !form.propietario.trim()) {
      setMsg({ ok: false, texto: "Cargá al menos el legajo, el expediente o el propietario." });
      return;
    }
    setGuardando(true);
    setMsg(null);
    try {
      const id = await guardarObra(seleccion?.id ?? null, form, motivo);
      // Recargar la lista; la obra guardada queda primera (orden por última modificación).
      let recientes = await buscarObras(q.trim(), 150);
      if (!recientes.some(o => o.id === id)) { setQ(""); recientes = await buscarObras("", 150); }
      setLista(recientes);
      const guardada = recientes.find(o => o.id === id) ?? null;
      if (guardada) { setSeleccion(guardada); setForm(filaAForm(guardada)); }
      setNueva(false);
      setMotivo("");
      setHistorial(null);
      setMsg({ ok: true, texto: nueva ? "Obra cargada." : "Cambios guardados." });
    } catch (e) {
      setMsg({ ok: false, texto: e instanceof Error ? e.message : String(e) });
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!isAdmin || !seleccion) return;
    if (!motivo.trim()) { setMsg({ ok: false, texto: "Escribí el motivo del borrado." }); return; }
    setGuardando(true);
    try {
      await borrarObra(seleccion.id, motivo);
      setLista(l => l.filter(o => o.id !== seleccion.id));
      cerrar();
      setMsg({ ok: true, texto: "Obra borrada. Queda un respaldo en la base." });
    } catch (e) {
      setMsg({ ok: false, texto: e instanceof Error ? e.message : String(e) });
    } finally {
      setGuardando(false);
      setConfirmarBorrado(false);
    }
  };

  const verHistorial = async () => {
    if (!seleccion) return;
    try { setHistorial(await historialObra(seleccion.id)); }
    catch (e) { setMsg({ ok: false, texto: e instanceof Error ? e.message : String(e) }); }
  };

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground text-sm"><Loader2 className="animate-spin mr-2" size={16} />Verificando sesión…</div>;
  }

  if (!puedeVer) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "hsl(220 16% 9%)" }}>
        <div className="max-w-sm text-center space-y-3">
          <ShieldAlert className="mx-auto text-amber-400" size={28} />
          <div className="text-sm text-foreground font-semibold">Acceso restringido</div>
          <div className="text-xs text-muted-foreground">La gestión de obras es para el administrador y los agentes municipales. Ingresá con tu cuenta desde el visor.</div>
          <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-primary"><ArrowLeft size={12} />Volver al visor</Link>
        </div>
      </div>
    );
  }

  const editando = nueva || seleccion != null;
  const soloLectura = !isAdmin;
  // Obras de planillas: superficies y ubicación van por parcela.
  const parcelas = !nueva ? (seleccion?.parcelas ?? []) : [];
  const porParcela = parcelas.length > 0 && seleccion?.origen !== "carga_visor";
  const camposVisibles = porParcela ? CAMPOS.filter(c => !c.key.startsWith("m2_")) : CAMPOS;
  const suma = (k: keyof ParcelaObra) => parcelas.reduce((a, p) => a + (Number(p[k]) || 0), 0);

  return (
    <div className="min-h-screen flex flex-col text-foreground" style={{ background: "hsl(220 16% 9%)" }}>
      <header className="flex items-center gap-3 px-4 py-2.5 border-b border-border" style={{ background: "hsl(220 16% 12%)" }}>
        <Link href="/" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft size={14} />Visor</Link>
        <div className="text-sm font-semibold">Gestión de obras</div>
        <div className="text-[11px] text-muted-foreground hidden sm:block">
          {isAdmin ? "Administrador: carga, modificación y borrado" : "Agente: solo consulta"}
        </div>
        <div className="flex items-center gap-1 ml-2 text-[11px]">
          {(["lista", "duplicados"] as const).map(v => (
            <button key={v} onClick={() => setVista(v)} className={`px-2.5 py-1 rounded-md border ${vista === v ? "border-primary/50 bg-primary/10 text-foreground" : "border-border text-muted-foreground"}`}>
              {v === "lista" ? "Obras" : "Posibles duplicados"}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {isAdmin && (
          <button onClick={abrirNueva} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus size={13} />Nueva obra
          </button>
        )}
      </header>

      {vista === "duplicados" && (
        <div className="flex-1 overflow-y-auto">
          <DuplicadosPanel isAdmin={isAdmin} onAbrirObra={id => { setVista("lista"); setQ(id); void abrirPorId(id); }} />
        </div>
      )}
      <div className={`flex-1 flex flex-col lg:flex-row min-h-0 ${vista === "duplicados" ? "hidden" : ""}`}>
        {/* Lista */}
        <section className={`lg:w-[44%] border-r border-border flex flex-col min-h-0 ${editando ? "hidden lg:flex" : "flex"}`}>
          <form className="p-3 flex gap-2" onSubmit={e => { e.preventDefault(); void buscar(q); }}>
            <div className="relative flex-1">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Legajo, nomenclatura, propietario, profesional o calle"
                className={inputCls + " pl-8"}
              />
            </div>
            <button type="submit" className="px-3 py-1.5 text-xs rounded-lg border border-border bg-card hover:text-foreground text-muted-foreground">Buscar</button>
            <button type="button" onClick={() => { setQ("sin ubicar"); void buscar("sin ubicar"); }} className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-500/30 text-amber-300 hover:bg-amber-500/10" title="Obras sin punto en el mapa">Sin ubicar</button>
            <button type="button" onClick={() => { setQ("en tramite"); void buscar("en tramite"); }} className="px-2.5 py-1.5 text-xs rounded-lg border border-sky-500/30 text-sky-300 hover:bg-sky-500/10" title="Trámites observados o en curso">En trámite</button>
          </form>
          <div className="px-3 pb-1 text-[10px] text-muted-foreground">
            {buscando ? "Buscando…" : `${lista.length} obra(s)${lista.length >= 150 ? " — se muestran las primeras 150, afiná la búsqueda" : ""}`}
          </div>
          {errLista && <div className="mx-3 mb-2 text-xs text-red-400">{errLista}</div>}
          <div className="flex-1 overflow-y-auto divide-y divide-border/50" data-testid="obras-lista">
            {lista.map(o => (
              <button
                key={o.id}
                onClick={() => abrir(o)}
                className={`w-full text-left px-3 py-2 hover:bg-card/60 transition-colors ${seleccion?.id === o.id ? "bg-primary/10" : ""}`}
              >
                <div className="flex items-baseline gap-2 text-xs">
                  <span className="font-semibold">{o.legajo ? `Legajo ${o.legajo}` : "Sin legajo"}</span>
                  {o.fecha_visado ? <span className="text-muted-foreground">{o.fecha_visado}</span>
                    : o.anio ? <span className="text-muted-foreground">{o.anio}</span> : null}
                  {o.estado === "en_tramite" && <span className="text-[10px] text-sky-300">en trámite</span>}
                  {(o.parcelas?.length ?? 0) > 1 && <span className="text-[10px] text-sky-300">{o.parcelas?.length} parcelas</span>}
                  <span className="flex-1" />
                  {o.lon == null && <span className="text-[10px] text-amber-400" title="Sin ubicación en el mapa">sin punto</span>}
                </div>
                <div className="text-[11px] text-foreground/80 truncate">{o.propietario || "—"}</div>
                <div className="text-[10px] text-muted-foreground truncate">
                  {[o.ubicacion, o.destino_uso, fmtM2(o.m2_total)].filter(Boolean).join(" · ")}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Formulario */}
        <section className={`flex-1 overflow-y-auto ${editando ? "block" : "hidden lg:block"}`}>
          {!editando ? (
            <div className="h-full flex items-center justify-center p-8 text-xs text-muted-foreground text-center">
              {msg ? <span className={msg.ok ? "text-emerald-300" : "text-red-400"}>{msg.texto}</span>
                : isAdmin ? "Elegí una obra de la lista para verla o corregirla, o cargá una nueva." : "Elegí una obra de la lista para verla."}
            </div>
          ) : (
            <form onSubmit={guardar} className="p-4 space-y-4 max-w-3xl">
              <div className="flex items-center gap-2">
                <div className="text-sm font-semibold">
                  {nueva ? "Nueva obra" : `Legajo ${seleccion?.legajo ?? "s/n"}`}
                </div>
                {!nueva && seleccion?.origen && <span className="text-[10px] text-muted-foreground">Origen: {seleccion.origen}</span>}
                {soloLectura && <span className="flex items-center gap-1 text-[10px] text-amber-300"><Lock size={10} />solo lectura</span>}
                <div className="flex-1" />
                <button type="button" onClick={cerrar} className="lg:hidden text-muted-foreground"><X size={16} /></button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {camposVisibles.map(c => (
                  <label key={c.key} className={c.ancho === "full" ? "sm:col-span-2" : ""}>
                    <span className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">{c.label}</span>
                    <input
                      type={c.tipo === "date" ? "date" : "text"}
                      inputMode={c.tipo === "num" ? "decimal" : undefined}
                      value={form[c.key]}
                      disabled={soloLectura}
                      onChange={e => setForm(f => ({ ...f, [c.key]: e.target.value }))}
                      placeholder={c.ayuda ?? ""}
                      className={inputCls}
                    />
                  </label>
                ))}
              </div>

              {porParcela && (
                <div className="rounded-lg border border-border/60 bg-card/30 p-3 space-y-3" data-testid="parcelas-legajo">
                  <div className="flex items-center gap-2">
                    <MapPin size={13} className="text-primary" />
                    <span className="text-xs font-semibold">
                      {parcelas.length === 1 ? "Parcela y superficies" : `El legajo abarca ${parcelas.length} parcelas`}
                    </span>
                    {seleccion?.estado === "en_tramite" && <span className="text-[10px] text-sky-300">en trámite</span>}
                  </div>
                  {parcelas.map(p => (
                    <div key={p.id} className="rounded-md bg-black/20 p-2.5 space-y-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-semibold">Parcela {p.orden}</span>
                        <span className="font-mono text-muted-foreground">{p.ncp ?? "sin nomenclatura"}</span>
                        {p.nomenclatura && <span className="text-muted-foreground">Sec {p.nomenclatura.seccion} · Gr {p.nomenclatura.grupo} · Mz {p.nomenclatura.manzana} · Pc {p.nomenclatura.parcela}</span>}
                        <div className="flex-1" />
                        <span className={p.lon != null ? "text-emerald-300" : "text-amber-300"}>{p.lon != null ? "con punto" : "sin punto"}</span>
                        {!soloLectura && (
                          <button type="button" onClick={() => setParcelaAUbicar(p)} className="px-2 py-0.5 rounded-md border border-primary/40 text-primary hover:bg-primary/10">
                            {p.lon != null ? "Corregir ubicación" : "Ubicar en el mapa"}
                          </button>
                        )}
                      </div>
                      <div className="text-muted-foreground">
                        {[p.partida_municipal && `Partida munic. ${p.partida_municipal}`, p.partida_provincial && `prov. ${p.partida_provincial}`,
                          p.plano_mensura && `Plano ${p.plano_mensura}`, p.manzana && `Mz ${p.manzana}`, p.parcela && `Pc ${p.parcela}`,
                          p.ex_quinta && `Ex quinta ${p.ex_quinta}`, p.concesion && `Concesión ${p.concesion}`, p.ubicacion].filter(Boolean).join(" · ")}
                      </div>
                      <BalanceSuperficies datos={p} compacto />
                      {(p.terreno != null || p.fos != null || p.fot != null) && (
                        <div className="text-muted-foreground tabular-nums">
                          {[p.terreno != null && `Terreno ${Number(p.terreno).toLocaleString("es-AR", { maximumFractionDigits: 2 })} m²`,
                            p.fos != null && `FOS ${Number(p.fos).toLocaleString("es-AR", { maximumFractionDigits: 3 })}`,
                            p.fot != null && `FOT ${Number(p.fot).toLocaleString("es-AR", { maximumFractionDigits: 3 })}`].filter(Boolean).join(" · ")}
                        </div>
                      )}
                      {p.observaciones && <div className="italic text-muted-foreground">{p.observaciones}</div>}
                      {p.ubicado_por && <div className="text-[10px] text-muted-foreground">Ubicada por: {p.ubicado_por}</div>}
                    </div>
                  ))}
                  {parcelas.length > 1 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Total del legajo</div>
                      <BalanceSuperficies datos={{
                        m2_antecedente_vivienda: suma("m2_antecedente_vivienda"), m2_antecedente_local: suma("m2_antecedente_local"),
                        m2_relevado_vivienda: suma("m2_relevado_vivienda"), m2_relevado_local: suma("m2_relevado_local"),
                        m2_a_construir_vivienda: suma("m2_a_construir_vivienda"), m2_a_construir_local: suma("m2_a_construir_local"),
                      }} />
                    </div>
                  )}
                </div>
              )}

              {!porParcela && (
              <div className="rounded-lg border border-border/60 bg-card/30 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <MapPin size={13} className="text-primary" />
                  <span className="text-xs font-semibold">Parcela y ubicación</span>
                  <div className="flex-1" />
                  {!soloLectura && (
                    <button type="button" onClick={() => setMapaAbierto(true)} className="px-2.5 py-1 text-[11px] rounded-lg border border-primary/40 text-primary hover:bg-primary/10">
                      Elegir en el mapa
                    </button>
                  )}
                </div>
                {!nueva && seleccion?.planilla && Object.keys(seleccion.planilla).length > 0 && (
                  <DatosPlanilla planilla={seleccion.planilla} />
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="sm:col-span-3">
                    <span className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Nomenclatura catastral</span>
                    <input value={form.ncp} disabled={soloLectura} onChange={e => setForm(f => ({ ...f, ncp: e.target.value.trim() }))}
                      placeholder="0100010000000182--019--" className={inputCls + " font-mono"} />
                  </label>
                  <label>
                    <span className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Latitud</span>
                    <input value={form.lat} disabled={soloLectura} onChange={e => setForm(f => ({ ...f, lat: e.target.value }))} placeholder="-32.22" className={inputCls} />
                  </label>
                  <label>
                    <span className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Longitud</span>
                    <input value={form.lon} disabled={soloLectura} onChange={e => setForm(f => ({ ...f, lon: e.target.value }))} placeholder="-58.14" className={inputCls} />
                  </label>
                  {!soloLectura && (form.lat || form.lon) && (
                    <button type="button" onClick={() => setForm(f => ({ ...f, lat: "", lon: "" }))} className="self-end px-2 py-1.5 text-[11px] text-muted-foreground hover:text-foreground">
                      Quitar punto
                    </button>
                  )}
                </div>
              </div>
              )}

              {isAdmin && (
                <label className="block">
                  <span className="block text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Motivo del cambio (queda en el historial)</span>
                  <input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder={nueva ? "Opcional" : "Ej.: corrección según legajo físico"} className={inputCls} />
                </label>
              )}

              {msg && <div className={`text-xs rounded-lg px-3 py-2 border ${msg.ok ? "text-emerald-300 bg-emerald-500/10 border-emerald-500/20" : "text-red-400 bg-red-500/10 border-red-500/20"}`}>{msg.texto}</div>}

              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <button type="submit" disabled={guardando || !cambios} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-primary text-primary-foreground disabled:opacity-50">
                    {guardando ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                    {nueva ? "Cargar obra" : "Guardar cambios"}
                  </button>
                )}
                {!nueva && (
                  <button type="button" onClick={() => void verHistorial()} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground">
                    <History size={12} />Historial
                  </button>
                )}
                <div className="flex-1" />
                {isAdmin && !nueva && (
                  confirmarBorrado ? (
                    <span className="flex items-center gap-2 text-xs">
                      <span className="text-red-300">¿Borrar esta obra?</span>
                      <button type="button" onClick={() => void borrar()} disabled={guardando} className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white">Sí, borrar</button>
                      <button type="button" onClick={() => setConfirmarBorrado(false)} className="px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground">No</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmarBorrado(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-red-500/30 text-red-300 hover:bg-red-500/10">
                      <Trash2 size={12} />Borrar
                    </button>
                  )
                )}
              </div>
              {isAdmin && confirmarBorrado && <div className="text-[10px] text-muted-foreground">Para borrar hace falta el motivo. La obra se guarda completa en un respaldo y se puede restaurar.</div>}

              {historial && (
                <div className="rounded-lg border border-border/60">
                  <div className="px-3 py-2 text-xs font-semibold border-b border-border/60">Historial de cambios ({historial.length})</div>
                  {historial.length === 0 && <div className="px-3 py-2 text-[11px] text-muted-foreground">Sin cambios registrados desde que se importó.</div>}
                  <div className="divide-y divide-border/40 max-h-72 overflow-y-auto">
                    {historial.map((h, i) => (
                      <div key={i} className="px-3 py-1.5 text-[11px]">
                        <span className="text-muted-foreground">{new Date(h.fecha).toLocaleString("es-AR")} · {h.usuario}</span>
                        <div>
                          <span className="font-semibold">{NOMBRES_CAMPO[h.campo] ?? h.campo}:</span>{" "}
                          <span className="text-red-300/80 line-through">{h.anterior ?? "vacío"}</span> → <span className="text-emerald-300">{h.nuevo ?? "vacío"}</span>
                        </div>
                        {h.motivo && <div className="text-muted-foreground">Motivo: {h.motivo}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}
        </section>
      </div>

      {parcelaAUbicar && seleccion && (
        <ParcelPickerMap
          ncpInicial={parcelaAUbicar.ncp || undefined}
          lonInicial={parcelaAUbicar.lon ?? null}
          latInicial={parcelaAUbicar.lat ?? null}
          datos={{
            legajo: `${seleccion.legajo ?? "s/n"}${parcelas.length > 1 ? ` · parcela ${parcelaAUbicar.orden} de ${parcelas.length}` : ""}`,
            ubicacion: parcelaAUbicar.ubicacion ?? seleccion.ubicacion,
            direccion: seleccion.direccion_obra,
            ncp: parcelaAUbicar.ncp,
            planilla: parcelaParaSelector(parcelaAUbicar),
          }}
          onCerrar={() => setParcelaAUbicar(null)}
          onElegir={async p => {
            const id = seleccion.id;
            try {
              await ubicarParcela(parcelaAUbicar.id, p.ncp, p.lon, p.lat, motivo);
              setParcelaAUbicar(null);
              const r = await buscarObras(id, 1);
              if (r[0]) { setSeleccion(r[0]); setForm(filaAForm(r[0])); setLista(l => l.map(o => (o.id === id ? r[0] : o))); }
              setMsg({ ok: true, texto: `Parcela ${parcelaAUbicar.orden} ubicada.` });
            } catch (e) {
              setParcelaAUbicar(null);
              setMsg({ ok: false, texto: e instanceof Error ? e.message : String(e) });
            }
          }}
        />
      )}
      {mapaAbierto && (
        <ParcelPickerMap
          ncpInicial={form.ncp || undefined}
          datos={{
            legajo: form.legajo || seleccion?.legajo,
            ubicacion: form.ubicacion || seleccion?.ubicacion,
            direccion: form.direccion_obra || null,
            ncp: form.ncp || seleccion?.ncp,
            planilla: seleccion?.planilla ?? null,
          }}
          lonInicial={form.lon ? Number(form.lon) : null}
          latInicial={form.lat ? Number(form.lat) : null}
          onCerrar={() => setMapaAbierto(false)}
          onElegir={p => {
            setForm(f => ({ ...f, ncp: p.ncp ?? f.ncp, lon: p.lon.toFixed(7), lat: p.lat.toFixed(7) }));
            setMapaAbierto(false);
          }}
        />
      )}
    </div>
  );
}

const ETIQUETAS_PLANILLA: [string, string][] = [
  ["manzana", "Manzana (planilla)"], ["parcela", "Parcela (planilla)"], ["ex_quinta", "Ex quinta"],
  ["concesion", "Concesión"], ["partida_municipal", "Partida municipal"], ["partida_provincial", "Partida provincial"],
  ["plano_de_mensura", "Plano de mensura"], ["ubicacion_planilla", "Ubicación (planilla)"],
  ["calidad_ubicacion", "Calidad de ubicación"], ["ubicado_por", "Ubicada por"],
];

/** Datos de la planilla original útiles para ubicar la obra a mano. */
function DatosPlanilla({ planilla }: { planilla: Record<string, unknown> }) {
  const nom = planilla.nomenclatura as Record<string, number> | undefined;
  const filas = ETIQUETAS_PLANILLA.filter(([k]) => planilla[k] != null && planilla[k] !== "");
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] rounded-md bg-black/20 px-2.5 py-2" data-testid="datos-planilla">
      {nom && (
        <div className="sm:col-span-2"><span className="text-muted-foreground">Nomenclatura:</span>{" "}
          Sec {nom.seccion} · Gr {nom.grupo} · Mz {nom.manzana} · Pc {nom.parcela}</div>
      )}
      {filas.map(([k, l]) => (
        <div key={k} className="min-w-0 truncate"><span className="text-muted-foreground">{l}:</span> {String(planilla[k])}</div>
      ))}
    </div>
  );
}
