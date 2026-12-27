import { useEffect, useState } from "react";
import { Lock, ShieldCheck, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { canSeePersonalData } from "@/lib/auth";
import BalanceSuperficies, { tieneSuperficies } from "@/components/BalanceSuperficies";
import {
  consultarObrasDeParcela,
  consultarTitular,
  type ObraDeParcela,
  type TitularParcela,
} from "@/lib/supabase";

/**
 * Datos internos de una parcela, servidos por Supabase solo a usuarios con rol.
 * No están en los archivos públicos del visor. Cada consulta de datos personales
 * queda registrada en la base (privado.consultas_log).
 */
export default function PrivateParcelData({ ncp }: { ncp: string }) {
  const { user } = useAuth();
  const role = user?.role;
  const personal = canSeePersonalData(role);
  const allowed = personal || role === "registrado";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titulares, setTitulares] = useState<TitularParcela[] | null>(null);
  const [obras, setObras] = useState<ObraDeParcela[] | null>(null);

  useEffect(() => {
    setTitulares(null);
    setObras(null);
    setError(null);
  }, [ncp, role]);

  if (!allowed) return null;

  const consultar = async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, o] = await Promise.all([
        personal ? consultarTitular(ncp) : Promise.resolve([] as TitularParcela[]),
        consultarObrasDeParcela(ncp),
      ]);
      setTitulares(t);
      setObras(o);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  const loaded = obras !== null;

  return (
    <div className="mx-3 my-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5">
      <div className="flex items-center gap-1.5 px-3 pt-2 text-[11px] font-semibold text-emerald-300">
        <Lock size={11} />
        Datos internos {personal ? "(uso municipal)" : "(profesional)"}
      </div>
      {!loaded && (
        <div className="px-3 py-2 space-y-2">
          <div className="text-[10px] text-muted-foreground leading-relaxed">
            {personal
              ? "Titular registrado y obras de esta parcela. La consulta queda registrada con tu usuario."
              : "Obras registradas en esta parcela (sin datos personales)."}
          </div>
          <button
            onClick={() => void consultar()}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition-colors disabled:opacity-60"
          >
            {loading ? <Loader2 size={11} className="animate-spin" /> : <ShieldCheck size={11} />}
            {loading ? "Consultando…" : "Consultar"}
          </button>
        </div>
      )}
      {error && <div className="mx-3 mb-2 text-[10px] text-red-400">{error}</div>}
      {loaded && (
        <div className="px-3 py-2 space-y-2 text-[11px]">
          {personal && (
            <div>
              <div className="text-[10px] text-muted-foreground mb-0.5">Titular</div>
              {titulares && titulares.length > 0 ? (
                titulares.map(t => (
                  <div key={t.ncp} className="text-foreground">
                    {t.nombre || "Sin dato"}
                    {t.titularidad_clase && <span className="text-muted-foreground"> · {t.titularidad_clase}</span>}
                    {t.fuente && <div className="text-[9px] text-muted-foreground">Fuente: {t.fuente}</div>}
                  </div>
                ))
              ) : (
                <div className="text-muted-foreground">Sin titular cargado para esta parcela.</div>
              )}
            </div>
          )}
          <div>
            <div className="text-[10px] text-muted-foreground mb-0.5">Obras registradas ({obras.length})</div>
            {obras.length === 0 && <div className="text-muted-foreground">Sin obras registradas en la base.</div>}
            {obras.map((o, i) => (
              <div key={`${o.legajo ?? ""}-${i}`} className="border-t border-border/40 pt-1 mt-1">
                <div className="text-foreground">
                  {o.legajo ? `Legajo ${o.legajo}` : "Sin legajo"}
                  {o.fecha_visado ? <span className="text-muted-foreground"> · {o.fecha_visado}</span>
                    : o.anio ? <span className="text-muted-foreground"> · {o.anio}</span> : null}
                  {o.estado === "en_tramite" && <span className="text-sky-300"> · en trámite</span>}
                  {o.coincidencia === "aproximada" && (
                    <span className="text-amber-400" title="La nomenclatura de la planilla de obras no tiene sección; se asoció por manzana y parcela."> · coincidencia aprox.</span>
                  )}
                </div>
                {(o.tipo || o.destino_uso) && (
                  <div className="text-muted-foreground">{[o.tipo, o.destino_uso].filter(Boolean).join(" · ")}</div>
                )}
                {(o.parcelas_cantidad ?? 1) > 1 && (
                  <div className="text-sky-300">El legajo abarca {o.parcelas_cantidad} parcelas; las superficies son las de esta parcela.</div>
                )}
                {personal && o.propietario && <div>Propietario: {o.propietario}</div>}
                {o.profesional && <div>Profesional: {o.profesional}</div>}
                {o.constructor && <div>Constructor: {o.constructor}</div>}
                {tieneSuperficies(o) ? (
                  <div className="mt-1"><BalanceSuperficies datos={o} compacto /></div>
                ) : o.m2_total != null && Number(o.m2_total) > 0 ? (
                  <div className="text-muted-foreground">{Number(o.m2_total).toLocaleString("es-AR", { maximumFractionDigits: 2 })} m² (sin desglose)</div>
                ) : null}
                {(o.fos != null || o.fot != null || o.terreno != null) && (
                  <div className="text-muted-foreground">
                    {[o.terreno != null && `Terreno ${Number(o.terreno).toLocaleString("es-AR", { maximumFractionDigits: 2 })} m²`,
                      o.fos != null && `FOS ${Number(o.fos).toLocaleString("es-AR", { maximumFractionDigits: 2 })}`,
                      o.fot != null && `FOT ${Number(o.fot).toLocaleString("es-AR", { maximumFractionDigits: 2 })}`].filter(Boolean).join(" · ")}
                  </div>
                )}
                {personal && o.observaciones && <div className="text-muted-foreground italic">{o.observaciones}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
