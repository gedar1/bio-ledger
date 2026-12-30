import {
  formatValue,
  PAD_X,
  PLOT_HEIGHT,
  shortenLabel,
  shouldShowAxisLabel,
} from "@/shared/helpers";
import type { ChartData } from "@/types";

interface LineProps {
  title: string;
  data: ChartData;
  value?: string;
  label?: string;
  locale: string;
  width: number;
  height: number;
}

const LineChart = ({ data, title, width, height, locale }: LineProps) => {
  const { series, dimensionFormat } = data;
  const labelOf = (label: string) =>
    formatValue(label, dimensionFormat, locale);
  const money = (cents: number) => formatValue(cents, "cents", locale);
  const axisLabelOf = (label: string) => shortenLabel(label, locale);
  const step = (width - 2 * PAD_X) / Math.max(series.length, 1);
  const max = Math.max(0, ...series.map((s) => s.cents));
  return (
    <svg
      id="line-chart-component"
      role="img"
      aria-label={title}
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
    >
      <>
        <polyline
          fill="none"
          strokeWidth={3}
          className="stroke-primary"
          points={series
            .map((point, index) => {
              const x = PAD_X + index * step + step / 2;
              const y =
                max > 0
                  ? PLOT_HEIGHT - (point.cents / max) * PLOT_HEIGHT
                  : PLOT_HEIGHT;
              return `${x},${y}`;
            })
            .join(" ")}
        />
        {series.map((point, index) => {
          const x = PAD_X + index * step + step / 2;
          const y =
            max > 0
              ? PLOT_HEIGHT - (point.cents / max) * PLOT_HEIGHT
              : PLOT_HEIGHT;
          return (
            <g key={point.label}>
              <title>{`${labelOf(point.label)}: ${money(point.cents)}`}</title>
              <circle cx={x} cy={y} r={4} className="fill-primary" />
              {shouldShowAxisLabel(index, series.length) && (
                <text
                  x={x}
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
      </>
    </svg>
  );
};

export default LineChart;
