import { useEffect, useState } from "react";
import { Link2, Check, Building2, Droplets, Ruler, ChevronDown, CloudRain } from "lucide-react";
import { loadImpermData, sellado, type ImpermValor } from "@/lib/impermeabilizacion";
import type { ParcelInsight } from "@/lib/parcelInsights";
import { buildParcelLink, absorbenteEstado, ABSORBENTE_COLORS } from "@/lib/parcelInsights";

// Secciones de la ficha de parcela (al estilo de Ciudad 3D): normativa,
// potencial constructivo, inundacion y enlace directo para compartir.

function fmtM2(n: number): string {
  return `${Math.round(n).toLocaleString("es-AR")} m²`;
}

function Section({ icon, title, children, defaultOpen = true }: {
  icon: React.ReactNode; title: string; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-border/50">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center gap-2 px-4 py-2 text-left hover:bg-white/5"
      >
        {icon}
        <span className="text-[11px] font-semibold text-foreground flex-1">{title}</span>
        <ChevronDown size={12} className={`text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && <div className="px-4 pb-2.5 space-y-1">{children}</div>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <span className="text-[11px] text-muted-foreground w-32 flex-shrink-0">{label}</span>
      <span className="text-[11px] text-foreground font-medium break-words">{value}</span>
    </div>
  );
}

export default function ParcelSections({ insight, loading }: { insight: ParcelInsight | null; loading: boolean }) {
  const [copied, setCopied] = useState(false);
  const [imperm, setImperm] = useState<ImpermValor | null | undefined>(undefined);
  const parcelNcp = insight?.ncp;

  useEffect(() => {
    let cancelled = false;
    setImperm(undefined);
    if (!parcelNcp) return;
    loadImpermData().then((d) => { if (!cancelled) setImperm(d?.parcelas[parcelNcp] ?? null); });
    return () => { cancelled = true; };
  }, [parcelNcp]);

  if (loading && !insight) {
    return <div className="px-4 py-2 text-[11px] text-muted-foreground border-b border-border/50">Calculando ficha…</div>;
  }
  if (!insight) return null;

  const { zona, zonasAplicables, frentes, ponderado, fotAplicacion, areaM2, potencialM2, inundacion, ncp } = insight;

  const copyLink = async () => {
    if (!ncp) return;
    const link = buildParcelLink(ncp);
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt("Copiá el enlace de la parcela:", link);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div data-testid="parcel-sections">
      <Section icon={<Building2 size={12} className="text-emerald-400" />} title="Normativa urbanística">
        {zonasAplicables.length > 0 ? (
          <>
            <Row
              label="Zona de aplicación"
              value={zonasAplicables.map(z => z.zona).join(" + ") + (ponderado ? " (ponderada)" : "")}
            />
            {zona && !zonasAplicables.some(z => z.zona === zona.zona) && (
              <Row label="Zona del centro de la parcela" value={zona.zona} />
            )}
            {frentes.length > 0 && (
              <div className="mt-1 space-y-0.5">
                <div className="text-[10px] uppercase tracking-wide text-muted-foreground">Frentes</div>
                {frentes.map(f => {
                  const zr = zonasAplicables.find(z => z.zona === f.zona);
                  const retiro = zr?.categorias[0]?.retiroLM;
                  return (
                    <div key={f.calle} className="text-[11px] text-foreground/90">
                      {f.calle} · {f.longitudM.toLocaleString("es-AR", { maximumFractionDigits: 1 })} m · {f.zona ?? "sin zona"}
                      {retiro ? <span className="text-muted-foreground"> · retiro LM: {retiro}</span> : null}
                      {f.porLimiteCentro && <span className="text-amber-300"> · calle límite de Zona Centro: rige Centro en ambos frentes</span>}
                    </div>
                  );
                })}
              </div>
            )}
            {ponderado && (
              <div className="rounded-md bg-amber-400/10 border border-amber-400/20 px-2 py-1.5 mt-1">
                <div className="text-[11px] font-semibold text-foreground">Indicadores ponderados por frente</div>
                {ponderado.map(p => (
                  <div key={p.categoria} className="text-[10px] text-muted-foreground">
                    Cat. {p.categoria}: FOS {p.fos != null ? p.fos.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "—"} · FOT {p.fot != null ? p.fot.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "—"}
                  </div>
                ))}
                <div className="text-[10px] text-muted-foreground/80 mt-0.5">Promedio ponderado por la longitud de cada frente (lotes en esquina / pasantes).</div>
              </div>
            )}
            {zonasAplicables.map(zr => zr.categorias.length > 0 ? zr.categorias.map(c => (
              <div key={c.nomenclatura} className="rounded-md bg-white/5 px-2 py-1.5 mt-1">
                <div className="text-[11px] font-semibold text-foreground">{c.nombre} <span className="text-muted-foreground font-normal">({c.nomenclatura})</span></div>
                <div className="text-[10px] text-muted-foreground leading-snug">
                  FOS {c.fos} · FOT {c.fot} · Altura {c.alturaMax}<br />
                  Retiro LM {c.retiroLM} · Medianera {c.retiroMedianera} · Suelo absorbente {c.sueloAbsorbente}
                </div>
              </div>
            )) : <Row key={zr.zona} label={zr.zona} value="Indicadores no cargados para esta zona" />)}
            <p className="text-[10px] text-muted-foreground/70 pt-1">
              Categorías de edificación (art. 21): A vivienda individual · B multifamiliar, hotelería, salud, educación, culto · C comercial, administrativo, deportivo, cultural.
              Fuente: Ord. 130 (texto ordenado, mod. Ord. 2/2025). Información orientativa, no reemplaza el certificado urbanístico.
            </p>
          </>
        ) : (
          <p className="text-[11px] text-muted-foreground">La parcela no cae dentro de una zona cargada.</p>
        )}
      </Section>

      <Section icon={<Ruler size={12} className="text-sky-400" />} title="Potencial constructivo">
        <Row label="Superficie parcela" value={areaM2 != null ? fmtM2(areaM2) : "—"} />
        <Row label={ponderado ? "FOT ponderado (máx.)" : "FOT máximo zona"} value={fotAplicacion != null ? fotAplicacion.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "—"} />
        <Row label="m² edificables (máx.)" value={potencialM2 != null ? fmtM2(potencialM2) : "—"} />
        <p className="text-[10px] text-muted-foreground/70 pt-1">Superficie × FOT de aplicación. No descuenta lo construido ni retiros.</p>
      </Section>

      <Section icon={<Droplets size={12} className="text-orange-400" />} title="Riesgo de inundación" defaultOpen={Boolean(inundacion)}>
        {inundacion ? (
          <>
            <Row label="Cota de referencia" value="+10 m" />
            <Row label="Afectación" value={inundacion.afectacion} />
            {inundacion.ratio != null && inundacion.ratio > 0 && (
              <Row label="Porción afectada" value={`${Math.round(inundacion.ratio * 100)} %`} />
            )}
          </>
        ) : (
          <p className="text-[11px] text-muted-foreground">Sin afectación registrada por cota +10 m.</p>
        )}
      </Section>

      <Section icon={<CloudRain size={12} className="text-sky-400" />} title="Impermeabilización estimada" defaultOpen={false}>
        {imperm === undefined ? (
          <p className="text-[11px] text-muted-foreground">Cargando…</p>
        ) : imperm ? (
          <>
            <Row label="Sellado estimado" value={`${sellado(imperm).toFixed(0)} %`} />
            <Row label="Techos" value={`${imperm.t.toFixed(0)} % (cubiertos y semicubiertos)`} />
            {imperm.p ? <Row label="Piletas" value={`${imperm.p.toFixed(1)} %`} /> : null}
            <Row label="Sin vegetación" value={`${imperm.x.toFixed(0)} % (solados, cocheras, patios, suelo desnudo)`} />
            <Row label="Verde" value={`${imperm.v.toFixed(0)} %`} />
            <Row label="Coef. de escorrentía" value={`C ≈ ${imperm.c.toFixed(2)}`} />
            {insight.absorbenteExigido != null && (() => {
              const est = absorbenteEstado(imperm.v, imperm.t + (imperm.p ?? 0), insight.absorbenteExigido);
              const txt = est === "cumple" ? "Cumple (estimado)" : est === "dudoso" ? "Dudoso: depende de si el solado es absorbente" : "No cumple (estimado)";
              return (
                <>
                  <Row label="Suelo absorbente exigido" value={`${insight.absorbenteExigido.toLocaleString("es-AR", { maximumFractionDigits: 1 })} % (zona)`} />
                  <Row label="Verificación" value={<span style={{ color: ABSORBENTE_COLORS[est] }}>{txt}</span>} />
                </>
              );
            })()}
            <p className="text-[10px] text-muted-foreground/70 pt-1">
              Estimación: techos del catastro + vegetación Sentinel-2 (píxel de 10 m, verano 2025–26). En lotes chicos el
              valor es aproximado: cada píxel mezcla parcelas vecinas. No reemplaza un relevamiento de solados.
            </p>
          </>
        ) : (
          <p className="text-[11px] text-muted-foreground">Sin estimación para esta parcela.</p>
        )}
      </Section>

      {ncp && (
        <div className="px-4 py-2 border-b border-border/50">
          <button
            type="button"
            onClick={copyLink}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
            data-testid="button-copy-parcel-link"
          >
            {copied ? <Check size={12} className="text-emerald-400" /> : <Link2 size={12} />}
            {copied ? "Enlace copiado" : "Copiar enlace a esta parcela"}
          </button>
        </div>
      )}
    </div>
  );
}
