import { useCallback, useEffect, useState } from "react";
import { Loader2, Merge, Check, MapPin, User } from "lucide-react";
import {
  fusionarIdenticas, fusionarObras, identicosCantidad, marcarNoDuplicado, obrasDuplicadas, type GrupoDuplicado,
} from "@/lib/obrasAdmin";

const fmtM2 = (v: number | null) => (v == null ? "—" : `${Number(v).toLocaleString("es-AR", { maximumFractionDigits: 2 })} m²`);

/**
 * Revisión de posibles obras duplicadas. Admin: fusionar (se conserva la elegida y se
 * completan sus datos vacíos con los de las otras, que se borran con respaldo) o marcar
 * "no es duplicado". Agente: solo consulta.
 */
export default function DuplicadosPanel({ isAdmin, onAbrirObra }: { isAdmin: boolean; onAbrirObra: (id: string) => void }) {
  const [grupos, setGrupos] = useState<GrupoDuplicado[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [identicos, setIdenticos] = useState<{ grupos: number; obras_a_borrar: number } | null>(null);
  const [confirmarBloque, setConfirmarBloque] = useState(false);

  const cargar = useCallback(async () => {
    setError(null);
    try {
      const [g, i] = await Promise.all([obrasDuplicadas(300), identicosCantidad()]);
      setGrupos(g); setIdenticos(i);
    }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  }, []);

  const fusionarBloque = async () => {
    setOcupado("bloque"); setAviso(null);
    try {
      const r = await fusionarIdenticas();
      setAviso(`Listo: se fusionaron ${r.grupos} grupo(s) de copias idénticas y se borraron ${r.obras_borradas} copia(s), con respaldo.`);
      setConfirmarBloque(false);
      await cargar();
    } catch (e) { setAviso(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(null); }
  };
  useEffect(() => { void cargar(); }, [cargar]);

  const quitar = (clave: string) => setGrupos(g => (g ?? []).filter(x => x.clave !== clave));

  const fusionar = async (g: GrupoDuplicado) => {
    const conservar = elegida[g.clave] ?? g.obras[0].id;
    const borrar = g.obras.map(o => o.id).filter(id => id !== conservar);
    setOcupado(g.clave); setAviso(null);
    try {
      await fusionarObras(conservar, borrar, `duplicado (${g.criterio.toLowerCase()})`);
      quitar(g.clave);
      setAviso(`Fusionadas: se conservó una obra y se borraron ${borrar.length} copia(s) con respaldo.`);
    } catch (e) { setAviso(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(null); }
  };

  const noEs = async (g: GrupoDuplicado) => {
    setOcupado(g.clave); setAviso(null);
    try { await marcarNoDuplicado(g.clave); quitar(g.clave); }
    catch (e) { setAviso(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(null); }
  };

  if (error) return <div className="p-4 text-xs text-red-400">{error}</div>;
  if (!grupos) return <div className="p-4 text-xs text-muted-foreground flex items-center gap-2"><Loader2 size={12} className="animate-spin" />Buscando posibles duplicados…</div>;

  return (
    <div className="p-3 space-y-3" data-testid="duplicados">
      <div className="text-[11px] text-muted-foreground leading-relaxed">
        {grupos.length} grupo(s) de obras que parecen la misma: misma nomenclatura y fecha de visado sin legajos distintos, o mismo legajo, año, manzana y parcela.
        {isAdmin ? " Elegí cuál conservar: al fusionar se completan sus datos vacíos con los de las otras y las otras se borran (queda respaldo y el cambio en el historial)." : " Solo el administrador puede resolverlos."}
      </div>
      {isAdmin && identicos && identicos.grupos > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-[11px]" data-testid="bloque-identicos">
          <span>
            <b>{identicos.grupos}</b> grupo(s) son copias idénticas (mismo legajo, fecha, ubicación, parcela, expediente y m² con hasta 0,5 m² de diferencia; no cuentan un dato vacío ni la nomenclatura con o sin sección).
            Se borrarían <b>{identicos.obras_a_borrar}</b> copia(s), conservando en cada grupo la que tiene más datos.
          </span>
          <div className="flex-1" />
          {confirmarBloque ? (
            <>
              <span className="text-amber-300">¿Confirmás?</span>
              <button onClick={() => void fusionarBloque()} disabled={ocupado === "bloque"} className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-primary-foreground disabled:opacity-50">
                {ocupado === "bloque" ? <Loader2 size={11} className="animate-spin" /> : <Merge size={11} />}Sí, fusionar {identicos.grupos}
              </button>
              <button onClick={() => setConfirmarBloque(false)} className="px-2.5 py-1 rounded-md border border-border text-muted-foreground">No</button>
            </>
          ) : (
            <button onClick={() => setConfirmarBloque(true)} className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-primary-foreground">
              <Merge size={11} />Fusionar todas las copias idénticas
            </button>
          )}
        </div>
      )}
      {aviso && <div className="text-xs rounded-lg px-3 py-2 border border-border bg-card/40" data-testid="aviso-duplicados">{aviso}</div>}
      {grupos.length === 0 && <div className="text-xs text-emerald-300">No hay posibles duplicados pendientes.</div>}
      {grupos.map(g => {
        const sel = elegida[g.clave] ?? g.obras[0].id;
        return (
          <div key={g.clave} className="rounded-lg border border-border/70 bg-card/30">
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/50 text-[11px]">
              <span className="font-semibold">{g.cantidad} obras</span>
              <span className="text-muted-foreground">· {g.criterio}</span>
              <div className="flex-1" />
              {isAdmin && (
                <>
                  <button onClick={() => void noEs(g)} disabled={ocupado === g.clave} className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-muted-foreground hover:text-foreground disabled:opacity-50">
                    <Check size={11} />No es duplicado
                  </button>
                  <button onClick={() => void fusionar(g)} disabled={ocupado === g.clave} className="flex items-center gap-1 px-2 py-1 rounded-md bg-primary text-primary-foreground disabled:opacity-50">
                    {ocupado === g.clave ? <Loader2 size={11} className="animate-spin" /> : <Merge size={11} />}Fusionar
                  </button>
                </>
              )}
            </div>
            <div className="grid gap-px bg-border/40" style={{ gridTemplateColumns: `repeat(${Math.min(g.obras.length, 3)}, minmax(0, 1fr))` }}>
              {g.obras.map(o => (
                <label key={o.id} className={`block p-2.5 text-[11px] space-y-0.5 cursor-pointer ${sel === o.id ? "bg-primary/10" : "bg-[hsl(220_16%_10%)]"}`}>
                  <div className="flex items-center gap-1.5">
                    {isAdmin && <input type="radio" name={g.clave} checked={sel === o.id} onChange={() => setElegida(s => ({ ...s, [g.clave]: o.id }))} />}
                    <span className="font-semibold">{o.legajo ? `Legajo ${o.legajo}` : "Sin legajo"}</span>
                    <span className="text-muted-foreground">{o.fecha_visado ?? "sin fecha"}</span>
                    {isAdmin && sel === o.id && <span className="text-[10px] text-primary">se conserva</span>}
                  </div>
                  <div className="text-muted-foreground truncate" title={o.origen ?? ""}>{o.origen}</div>
                  <div className="truncate">{o.ubicacion || "—"}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{o.ncp ?? "sin nomenclatura"}</div>
                  <div>{[o.tipo, o.destino_uso].filter(Boolean).join(" · ") || "—"} · <span className="tabular-nums">{fmtM2(o.m2_total)}</span></div>
                  {o.expediente && <div className="text-muted-foreground">Exp. {o.expediente}</div>}
                  {o.profesional && <div className="text-muted-foreground truncate">Prof.: {o.profesional}</div>}
                  <div className="flex items-center gap-2 pt-0.5 text-[10px]">
                    <span className={o.tiene_punto ? "text-emerald-300" : "text-amber-300"}><MapPin size={10} className="inline" /> {o.tiene_punto ? "con punto" : "sin punto"}</span>
                    <span className={o.tiene_propietario ? "text-emerald-300" : "text-muted-foreground"}><User size={10} className="inline" /> {o.tiene_propietario ? "con propietario" : "sin propietario"}</span>
                    {o.cambios > 0 && <span className="text-sky-300">{o.cambios} cambio(s)</span>}
                    <button type="button" onClick={e => { e.preventDefault(); onAbrirObra(o.id); }} className="ml-auto text-primary hover:underline">ver</button>
                  </div>
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
