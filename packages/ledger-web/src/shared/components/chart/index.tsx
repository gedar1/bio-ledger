import { HEIGHT, WIDTH } from "@/shared/helpers";
import { LOCALE } from "@/shared/utils";
import type { ChartData, ChartKind } from "@/types";
import { useTranslation } from "react-i18next";
import PieChart from "./components/pieChart";
import BarChart from "./components/barChart";
import LineChart from "./components/line";

interface ChartProps {
  kind: ChartKind;
  data: ChartData;
  title: string;
}

/** Gráficos SVG ligeros que reutilizan los datos normalizados de las tablas. */
const Chart = ({ kind, data, title }: Readonly<ChartProps>) => {
  const { i18n } = useTranslation();
  const locale = LOCALE[i18n.language] ?? "nl-NL";

  if (kind === "pie") {
    return <PieChart data={data} title={title} locale={locale} />;
  }

  if (kind === "bar") {
    return (
      <BarChart
        data={data}
        title={title}
        locale={locale}
        width={WIDTH}
        height={HEIGHT}
      />
    );
  }
  if (kind === "line") {
    return (
      <LineChart
        data={data}
        title={title}
        locale={locale}
        width={WIDTH}
        height={HEIGHT}
      />
    );
  }
};

export default Chart;
