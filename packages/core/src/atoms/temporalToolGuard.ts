import { extractPeriodo } from "./periodExtraction.js";

export interface TemporalToolIssue {
  readonly argument: "year" | "periodo";
  readonly message: string;
}

function explicitYears(text: string): string[] {
  return [
    ...new Set(
      [...text.matchAll(/\b(\d{4})\b/g)].map((match) => match[1]),
    ),
  ];
}

/**
 * Comprueba que los argumentos temporales enviados por el LLM estén respaldados
 * por el mensaje actual. Las cadenas no pasan por esta función: sus extractores
 * ya resolvieron los valores antes de ejecutar la herramienta.
 */
export function findTemporalToolIssue(
  args: Readonly<Record<string, unknown>>,
  userInput: string,
  now: Date = new Date(),
): TemporalToolIssue | null {
  const year = args.year;
  if (typeof year === "string") {
    const years = explicitYears(userInput);
    if (years.length !== 1 || years[0] !== year) {
      return {
        argument: "year",
        message: `¿De qué año quieres la consulta? Indica ${now.getFullYear()} si te refieres al año actual u otro año en formato AAAA.`,
      };
    }
  }

  const periodo = args.periodo;
  if (typeof periodo === "string") {
    const extracted = extractPeriodo(userInput, now);
    if (extracted !== periodo) {
      return {
        argument: "periodo",
        message:
          "¿De qué mes o trimestre quieres la consulta? Indica un periodo como AAAA-MM o AAAA-Tn.",
      };
    }
  }

  return null;
}
