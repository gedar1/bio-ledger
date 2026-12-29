import type { ToneOption } from "@/types";

export const LANGUAGES = ["nl", "es", "en"] as const;

/** Locale de número y moneda según el idioma de la interfaz. */
export const LOCALE: Record<string, string> = {
  nl: "nl-NL",
  es: "es-ES",
  en: "en-GB",
};

export const VAT_RATES = [0, 9, 21] as const;

export type Tab = "accountant" | "client";

export const KEY = "ledger.session";

export const TONE_CLASSES: Record<NonNullable<ToneOption>, string> = {
  neutral: "bg-surface text-ink",
  success: "bg-green-100 text-green-800 border-green-200",
  warning: "bg-yellow-100 text-yellow-800 border-yellow-200",
  danger: "bg-red-100 text-red-800 border-red-200",
  none: "rounded-lg border border-hairline-soft",
  primary: "bg-primary text-white border-primary",
};
