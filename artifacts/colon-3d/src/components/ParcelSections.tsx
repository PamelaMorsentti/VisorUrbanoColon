import { useState } from "react";
import { Link2, Check, Building2, Droplets, Ruler, ChevronDown } from "lucide-react";
import type { ParcelInsight } from "@/lib/parcelInsights";
import { buildParcelLink } from "@/lib/parcelInsights";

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

  if (loading && !insight) {
    return <div className="px-4 py-2 text-[11px] text-muted-foreground border-b border-border/50">Calculando ficha…</div>;
  }
  if (!insight) return null;

  const { zona, areaM2, potencialM2, inundacion, ncp } = insight;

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
        {zona ? (
          <>
            <Row label="Zona" value={zona.zona} />
            {zona.categorias.length > 0 ? zona.categorias.map(c => (
              <div key={c.nomenclatura} className="rounded-md bg-white/5 px-2 py-1.5 mt-1">
                <div className="text-[11px] font-semibold text-foreground">{c.nombre} <span className="text-muted-foreground font-normal">({c.nomenclatura})</span></div>
                <div className="text-[10px] text-muted-foreground leading-snug">
                  FOS {c.fos} · FOT {c.fot} · Altura {c.alturaMax}<br />
                  Retiro LM {c.retiroLM} · Medianera {c.retiroMedianera} · Suelo absorbente {c.sueloAbsorbente}
                </div>
              </div>
            )) : <Row label="Indicadores" value="Sin datos cargados para esta zona" />}
            <p className="text-[10px] text-muted-foreground/70 pt-1">Fuente: Ord. 130/22. Información orientativa, no reemplaza el certificado urbanístico.</p>
          </>
        ) : (
          <p className="text-[11px] text-muted-foreground">La parcela no cae dentro de una zona de la Ord. 130/22.</p>
        )}
      </Section>

      <Section icon={<Ruler size={12} className="text-sky-400" />} title="Potencial constructivo">
        <Row label="Superficie parcela" value={areaM2 != null ? fmtM2(areaM2) : "—"} />
        <Row label="FOT máximo zona" value={zona?.fotMax != null ? zona.fotMax.toLocaleString("es-AR") : "—"} />
        <Row label="m² edificables (máx.)" value={potencialM2 != null ? fmtM2(potencialM2) : "—"} />
        {zona?.fotMin != null && zona.fotMax != null && zona.fotMin !== zona.fotMax && areaM2 != null && (
          <Row label="Rango por categoría" value={`${fmtM2(areaM2 * zona.fotMin)} – ${fmtM2(areaM2 * zona.fotMax)}`} />
        )}
        <p className="text-[10px] text-muted-foreground/70 pt-1">Superficie × FOT. No descuenta lo construido ni retiros.</p>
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
