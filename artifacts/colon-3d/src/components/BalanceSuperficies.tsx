/** Balance de superficies como en el plano: con antecedente, relevada y a construir,
 *  cada una en vivienda y local. Los antecedentes ya estaban aprobados: no son superficie nueva. */
export interface Superficies {
  m2_antecedente_vivienda?: number | null;
  m2_antecedente_local?: number | null;
  m2_relevado_vivienda?: number | null;
  m2_relevado_local?: number | null;
  m2_a_construir_vivienda?: number | null;
  m2_a_construir_local?: number | null;
}

const f = (v?: number | null) =>
  v == null || Number(v) === 0 ? "—" : Number(v).toLocaleString("es-AR", { maximumFractionDigits: 2 });
const s = (a?: number | null, b?: number | null) => (Number(a) || 0) + (Number(b) || 0);

export function totalDeclarado(x: Superficies) {
  return s(x.m2_antecedente_vivienda, x.m2_antecedente_local) + s(x.m2_relevado_vivienda, x.m2_relevado_local)
    + s(x.m2_a_construir_vivienda, x.m2_a_construir_local);
}

export function tieneSuperficies(x: Superficies) {
  return totalDeclarado(x) > 0;
}

export default function BalanceSuperficies({ datos, compacto = false }: { datos: Superficies; compacto?: boolean }) {
  const filas: [string, number | null | undefined, number | null | undefined][] = [
    ["Con antecedente", datos.m2_antecedente_vivienda, datos.m2_antecedente_local],
    ["Relevada", datos.m2_relevado_vivienda, datos.m2_relevado_local],
    ["A construir", datos.m2_a_construir_vivienda, datos.m2_a_construir_local],
  ];
  const cls = compacto ? "text-[10px]" : "text-[11px]";
  return (
    <table className={`w-full tabular-nums ${cls}`} data-testid="balance-superficies">
      <thead className="text-muted-foreground">
        <tr>
          <th className="text-left font-normal">m²</th>
          <th className="text-right font-normal">Vivienda</th>
          <th className="text-right font-normal">Local</th>
          <th className="text-right font-normal">Total</th>
        </tr>
      </thead>
      <tbody>
        {filas.map(([n, v, l]) => (
          <tr key={n} className="border-t border-border/30">
            <td className="pr-2">{n}</td>
            <td className="text-right">{f(v)}</td>
            <td className="text-right">{f(l)}</td>
            <td className="text-right">{f(s(v, l))}</td>
          </tr>
        ))}
        <tr className="border-t border-border/60 font-semibold">
          <td>Total declarado</td>
          <td className="text-right">{f(s(datos.m2_antecedente_vivienda, s(datos.m2_relevado_vivienda, datos.m2_a_construir_vivienda)))}</td>
          <td className="text-right">{f(s(datos.m2_antecedente_local, s(datos.m2_relevado_local, datos.m2_a_construir_local)))}</td>
          <td className="text-right">{f(totalDeclarado(datos))}</td>
        </tr>
      </tbody>
    </table>
  );
}
