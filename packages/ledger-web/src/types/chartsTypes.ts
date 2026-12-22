import type { ValueFormat } from "./chatPanel";

/** Tipos de gráfico que el front puede dibujar a partir de una tabla. */
export type ChartKind = "bar" | "line" | "pie";

export interface ChartData {
  /** Formato de la primera columna: "month" (serie temporal) o "text" (categorías). */
  dimensionFormat: ValueFormat;
  series: { label: string; cents: number }[];
}
