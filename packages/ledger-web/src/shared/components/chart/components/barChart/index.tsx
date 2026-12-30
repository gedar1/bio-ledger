import {
  formatValue,
  PAD_X,
  PLOT_HEIGHT,
  shortenLabel,
  shouldShowAxisLabel,
} from "@/shared/helpers";
import type { ChartData } from "@/types";

interface BarProps {
  title: string;
  data: ChartData;
  value?: string;
  label?: string;
  locale: string;
  width: number;
  height: number;
}
const BarChart = ({ data, title, width, height, locale }: BarProps) => {
  const { series, dimensionFormat } = data;
  const step = (width - 2 * PAD_X) / Math.max(series.length, 1);
  const max = Math.max(0, ...series.map((s) => s.cents));
  const labelOf = (label: string) =>
    formatValue(label, dimensionFormat, locale);
  const axisLabelOf = (label: string) => shortenLabel(label, locale);
  const money = (cents: number) => formatValue(cents, "cents", locale);
  return (
    <svg
      id="bar-chart-component"
      role="img"
      aria-label={title}
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
    >
      {series.map((point, index) => {
        const barWidth = step * 0.62;
        const x = PAD_X + index * step + (step - barWidth) / 2;
        const barHeight = max > 0 ? (point.cents / max) * PLOT_HEIGHT : 0;
        return (
          <g key={point.label}>
            <title>{`${labelOf(point.label)}: ${money(point.cents)}`}</title>
            <rect
              x={x}
              y={PLOT_HEIGHT - barHeight}
              width={barWidth}
              height={barHeight}
              rx={5}
              className="fill-primary"
            />
            {shouldShowAxisLabel(index, series.length) && (
              <text
                x={x + barWidth / 2}
                y={height - 10}
                textAnchor="middle"
                className="fill-steel text-[12px]"
              >
                {axisLabelOf(point.label)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
};

export default BarChart;
