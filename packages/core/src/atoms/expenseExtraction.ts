import type { BtwRate } from "./expenseRules.js";

export interface ExpenseTextHints {
  readonly intent: boolean;
  readonly moneyCandidates: readonly string[];
  readonly dateCandidates: readonly string[];
  readonly vatCandidates: readonly BtwRate[];
}

export interface ExpenseCategoryOption {
  readonly id: number;
  readonly nombre: string;
}

export interface ExpenseDraftControls {
  readonly client: boolean;
  readonly vat: boolean;
  readonly category: boolean;
}

export interface ExtractedExpenseDraft {
  readonly importe_cents?: number;
  readonly fecha?: string;
  readonly tasa_btw?: BtwRate;
  readonly categoria_id?: number;
  readonly confidence: Readonly<{
    amount?: number;
    date?: number;
    vat?: number;
    category?: number;
  }>;
}

const MONTHS: Readonly<Record<string, number>> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

const RELATIVE_DATES = new Set([
  "hoy",
  "ayer",
  "anteayer",
  "manana",
  "today",
  "yesterday",
  "tomorrow",
]);

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function detectExpenseDraftControls(text: string): ExpenseDraftControls {
  const normalized = normalize(text);
  return {
    client: /\bpara(?:\s|$)/.test(normalized),
    vat: /\b(?:iva|btw|vat)\b|\b(?:0|9|21)\s*%/.test(normalized),
    category: false,
  };
}

/** Detecta la intención, sin afirmar que el gasto deba crearse. */
export function hasExpenseRegistrationIntent(text: string): boolean {
  const normalized = normalize(text);
  const action =
    /\b(registrar|registro|registra|crear|crea|guardar|guarda|agregar|agrega|anadir|anade|apuntar|apunta|contabilizar|contabiliza|dar de alta)\b/.test(
      normalized,
    );
  const expense = /\b(gasto|gastos|factura|facturas|recibo|recibos)\b/.test(
    normalized,
  );
  return action && expense;
}

/** Encuentra importes, conservando el texto para que Jev pueda elegir el correcto. */
export function extractMoneyCandidates(text: string): string[] {
  const matches = text.match(
    /(?:€|eur|usd|\$)\s*\d[\d., ]+|\d[\d., ]+\s*(?:€|eur|usd|\$)|\b\d+(?:[.,]\d{1,2})\b/gi,
  );
  if (!matches) return [];
  return unique(
    matches.filter(
      (match) => !/\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(match),
    ),
  );
}

/** Convierte un candidato europeo o anglosajón a céntimos, sin redondear texto ambiguo. */
export function parseMoneyCandidate(candidate: string): number | null {
  const value = candidate
    .toLowerCase()
    .replace(/(?:eur|usd|€|\$)/g, "")
    .replace(/\s/g, "")
    .trim();
  if (!value) return null;

  const comma = value.lastIndexOf(",");
  const dot = value.lastIndexOf(".");
  let normalized: string;
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? "," : ".";
    const grouping = decimal === "," ? /\./g : /,/g;
    normalized = value.replace(grouping, "").replace(decimal, ".");
  } else if (comma >= 0) {
    normalized = value.replaceAll(".", "").replace(",", ".");
  } else if (dot >= 0) {
    const decimals = value.length - dot - 1;
    normalized = decimals === 3 ? value.replaceAll(".", "") : value;
  } else {
    normalized = value;
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Encuentra fechas absolutas y relativas que luego puede seleccionar Jev. */
export function extractDateCandidates(text: string): string[] {
  const normalized = normalize(text);
  const pattern =
    /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)|hoy|ayer|anteayer|manana|today|yesterday|tomorrow)\b/g;
  return unique(normalized.match(pattern) ?? []);
}

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  )
    return null;
  return `${year.toString().padStart(4, "0")}-${month
    .toString()
    .padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

/** Resuelve fechas elegidas por Jev en código, incluyendo relativas al día indicado. */
export function resolveDateCandidate(
  candidate: string,
  now: Date = new Date(),
): string | null {
  const value = normalize(candidate).trim();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const offset =
    value === "hoy" || value === "today"
      ? 0
      : value === "ayer" || value === "yesterday"
        ? -1
        : value === "anteayer"
          ? -2
          : 1;
  if (RELATIVE_DATES.has(value)) {
    today.setDate(today.getDate() + offset);
    return isoDate(today.getFullYear(), today.getMonth() + 1, today.getDate());
  }

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const numeric = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(value);
  if (numeric) {
    const year =
      Number(numeric[3]) < 100 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
    return isoDate(year, Number(numeric[2]), Number(numeric[1]));
  }

  const named = /^(\d{1,2})\s+de\s+([a-z]+)$/.exec(value);
  if (named) {
    const month = MONTHS[named[2]];
    return month ? isoDate(now.getFullYear(), month, Number(named[1])) : null;
  }
  return null;
}

/** Detecta una única tasa explícita; varias tasas se dejan para revisión. */
export function extractVatCandidates(text: string): BtwRate[] {
  const values = [
    ...text.matchAll(
      /(?:iva|btw|vat)\s*(?:del|de|al)?\s*(0|9|21)\s*%|\b(0|9|21)\s*%\s*(?:iva|btw|vat)/gi,
    ),
  ]
    .map((match) => Number(match[1] ?? match[2]) as BtwRate)
    .filter((value, index, all) => all.indexOf(value) === index);
  return values;
}

export function extractExpenseTextHints(text: string): ExpenseTextHints {
  return {
    intent: hasExpenseRegistrationIntent(text),
    moneyCandidates: extractMoneyCandidates(text),
    dateCandidates: extractDateCandidates(text),
    vatCandidates: extractVatCandidates(text),
  };
}
