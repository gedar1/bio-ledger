import type { ChartData, ChartKind, ChatCell, ValueFormat } from "@/types";

const MAX_POINTS = 24;
const MAX_PIE_SLICES = 8;

/**
 * Datos de gráfico de una tabla: la primera columna es la dimensión y la primera columna de
 * importe es la medida. Devuelve null si la tabla no tiene esa forma.
 */
export function chartDataOf(
  columns: { key: string; format: ValueFormat }[],
  rows: ChatCell[][],
): ChartData | null {
  const dimensionFormat = columns[0]?.format;
  if (dimensionFormat !== "month" && dimensionFormat !== "text") return null;
  const amountIndex = columns.findIndex((c) => c.format === "cents");
  if (amountIndex < 1 || rows.length < 2 || rows.length > MAX_POINTS)
    return null;
  const grouped = new Map<string, number>();
  for (const row of rows) {
    const label = String(row[0]);
    grouped.set(label, (grouped.get(label) ?? 0) + Number(row[amountIndex]));
  }
  return {
    dimensionFormat,
    series: [...grouped.entries()].map(([label, cents]) => ({ label, cents })),
  };
}

/**
 * Tipos de gráfico que tienen sentido para esos datos. Una serie por mes admite barras y línea.
 * Las categorías admiten barras y, si todos los importes son positivos y hay pocas, circular.
 */
export function chartKindsOf(data: ChartData | null): ChartKind[] {
  if (!data) return [];
  if (data.dimensionFormat === "month") return ["bar", "line"];
  const total = data.series.reduce((sum, s) => sum + s.cents, 0);
  const canPie =
    total > 0 &&
    data.series.every((s) => s.cents >= 0) &&
    data.series.length <= MAX_PIE_SLICES;
  return canPie ? ["bar", "pie"] : ["bar"];
}
