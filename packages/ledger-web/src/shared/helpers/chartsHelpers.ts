export const WIDTH = 720;
export const HEIGHT = 260;
export const PAD_X = 24;
export const LABEL_HEIGHT = 48;
export const PLOT_HEIGHT = HEIGHT - LABEL_HEIGHT;
export const MAX_AXIS_LABELS = 8;

export const sliceColor = (index: number, count: number) =>
  `hsl(${Math.round((index * 360) / count)} 70% 55%)`;

export const shortDateLabel = (
  label: string,
  locale: string,
): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
  if (!match) return null;
  const [, year, month, day] = match;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))));
};

export const shortMonthLabel = (
  label: string,
  locale: string,
): string | null => {
  const match = /^(\d{4})-(\d{2})$/.exec(label);
  if (!match) return null;
  const [, year, month] = match;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)));
};

export const shortenLabel = (label: string, locale: string): string => {
  return (
    shortDateLabel(label, locale) ??
    shortMonthLabel(label, locale) ??
    (label.length > 14 ? `${label.slice(0, 13)}…` : label)
  );
};

export const shouldShowAxisLabel = (index: number, count: number): boolean => {
  if (count <= MAX_AXIS_LABELS) return true;
  const step = Math.ceil(count / MAX_AXIS_LABELS);
  return index === 0 || index === count - 1 || index % step === 0;
};
