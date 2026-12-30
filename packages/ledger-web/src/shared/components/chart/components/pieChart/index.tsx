import { formatValue, sliceColor } from "@/shared/helpers";
import type { ChartData } from "@/types";

interface PieProps {
  title: string;
  data: ChartData;
  locale: string;
}

const PieChart = ({ data, title, locale }: PieProps) => {
  const { series, dimensionFormat } = data;

  const labelOf = (label: string) =>
    formatValue(label, dimensionFormat, locale);
  const money = (cents: number) => formatValue(cents, "cents", locale);
  const total = series.reduce((sum, s) => sum + s.cents, 0);
  const cx = 100;
  const cy = 100;
  const r = 90;
  let angle = -Math.PI / 2;
  const slices = series.map((s, index) => {
    const sweep = (s.cents / total) * 2 * Math.PI;
    const start = angle;
    angle += sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const d =
      series.length === 1
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`
        : `M ${cx} ${cy} L ${cx + r * Math.cos(start)} ${cy + r * Math.sin(start)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(angle)} ${cy + r * Math.sin(angle)} Z`;
    return { s, d, color: sliceColor(index, series.length) };
  });
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <svg
        id="pie-chart-component"
        role="img"
        aria-label={title}
        viewBox="0 0 200 200"
        className="h-48 w-48 shrink-0"
      >
        {slices.map(({ s, d, color }) => (
          <path key={s.label} d={d} fill={color}>
            <title>{`${labelOf(s.label)}: ${money(s.cents)}`}</title>
          </path>
        ))}
      </svg>
      <ul className="flex flex-col gap-1 text-sm">
        {slices.map(({ s, color }) => (
          <li key={s.label} className="flex items-center gap-2">
            <span
              className="inline-block h-3 w-3 rounded-sm"
              style={{ backgroundColor: color }}
            />
            <span>{labelOf(s.label)}</span>
            <span className="ml-auto pl-4 font-medium">{money(s.cents)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default PieChart;
