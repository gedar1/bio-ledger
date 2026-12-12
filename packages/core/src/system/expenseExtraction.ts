import { choice, type ChoiceResponse, TypeSafeClient } from "@typesafe-ai/sdk";
import { createLogger } from "../config/logger.js";
import {
  extractExpenseTextHints,
  parseMoneyCandidate,
  resolveDateCandidate,
  type ExpenseCategoryOption,
  type ExpenseTextHints,
  type ExtractedExpenseDraft,
} from "../atoms/expenseExtraction.js";
import type { BtwRate } from "../atoms/expenseRules.js";

const log = createLogger("ExpenseExtraction");
const NONE = "none";
const UNSPECIFIED = "unspecified";

let client: TypeSafeClient | null = null;

function getClient(): TypeSafeClient | null {
  const apiKey = process.env.TYPESAFE_API_KEY;
  if (!apiKey) return null;
  client ??= new TypeSafeClient({
    apiKey,
    defaultModel: "jev-latest",
    logLevel: "warn",
    timeout: 5000,
  });
  return client;
}

function criteriaFrom(
  values: readonly string[],
  noneLabel: string,
): Record<string, string> {
  return {
    ...Object.fromEntries(values.map((value) => [value, null])),
    [NONE]: noneLabel,
  };
}

function selected(
  answers: Record<string, ChoiceResponse>,
  key: string,
): ChoiceResponse | null {
  return answers[key] ?? null;
}

function fallback(hints: ExpenseTextHints): ExtractedExpenseDraft {
  const amount =
    hints.moneyCandidates.length === 1
      ? parseMoneyCandidate(hints.moneyCandidates[0])
      : null;
  const date =
    hints.dateCandidates.length === 1
      ? resolveDateCandidate(hints.dateCandidates[0])
      : null;
  return {
    ...(amount === null ? {} : { importe_cents: amount }),
    ...(date === null ? {} : { fecha: date }),
    ...(hints.vatCandidates.length === 1
      ? { tasa_btw: hints.vatCandidates[0] }
      : {}),
    confidence: {
      ...(amount === null ? {} : { amount: 1 }),
      ...(date === null ? {} : { date: 1 }),
      ...(hints.vatCandidates.length === 1 ? { vat: 1 } : {}),
    },
  };
}

/**
 * Jev selecciona entre candidatos encontrados por código. Los valores seleccionados se
 * normalizan en código y nunca se usan para crear un gasto sin revisión en la UI.
 */
export async function extractExpenseDraft(
  message: string,
  categories: readonly ExpenseCategoryOption[] = [],
): Promise<ExtractedExpenseDraft> {
  const hints = extractExpenseTextHints(message);
  const jev = getClient();
  if (
    !jev ||
    (!hints.moneyCandidates.length &&
      !hints.dateCandidates.length &&
      !categories.length)
  ) {
    return fallback(hints);
  }

  const questions: Record<string, ReturnType<typeof choice>> = {
    vat: choice(
      "¿Qué tasa de IVA menciona el mensaje para este gasto? Elige unspecified si no la menciona.",
      {
        "0": "IVA del 0%",
        "9": "IVA del 9%",
        "21": "IVA del 21%",
        [UNSPECIFIED]: "El mensaje no indica una tasa de IVA",
      },
    ),
  };
  if (hints.moneyCandidates.length) {
    questions.amount = choice(
      "¿Cuál de estos importes es el importe total del gasto que el usuario quiere registrar?",
      criteriaFrom(
        hints.moneyCandidates,
        "Ninguno de estos importes es el gasto solicitado",
      ),
    );
  }
  if (hints.dateCandidates.length) {
    questions.date = choice(
      "¿Cuál de estas fechas corresponde a la fecha del gasto que el usuario quiere registrar?",
      criteriaFrom(
        hints.dateCandidates,
        "El mensaje no indica la fecha del gasto",
      ),
    );
  }
  if (categories.length) {
    questions.category = choice(
      "¿Qué categoría existente corresponde mejor al gasto descrito en el mensaje? Elige unspecified si no hay suficiente información.",
      {
        ...Object.fromEntries(
          categories.map((category) => [String(category.id), category.nombre]),
        ),
        [UNSPECIFIED]:
          "El mensaje no permite seleccionar una categoría con seguridad",
      },
    );
  }

  try {
    const response = await jev.systemOne({ state: message, questions });
    const answers = response.answers as Record<string, ChoiceResponse>;
    const amountAnswer = selected(answers, "amount");
    const dateAnswer = selected(answers, "date");
    const vatAnswer = selected(answers, "vat");
    const categoryAnswer = selected(answers, "category");
    const amountCandidate =
      amountAnswer && amountAnswer.choice !== NONE
        ? parseMoneyCandidate(amountAnswer.choice)
        : null;
    const date =
      dateAnswer && dateAnswer.choice !== NONE
        ? resolveDateCandidate(dateAnswer.choice)
        : null;
    const vat =
      vatAnswer && vatAnswer.choice !== UNSPECIFIED
        ? (Number(vatAnswer.choice) as BtwRate)
        : undefined;
    const categoryId =
      categoryAnswer && categoryAnswer.choice !== UNSPECIFIED
        ? Number(categoryAnswer.choice)
        : undefined;

    return {
      ...(amountCandidate === null ? {} : { importe_cents: amountCandidate }),
      ...(date === null ? {} : { fecha: date }),
      ...(vat === undefined ? {} : { tasa_btw: vat }),
      ...(categoryId === undefined ? {} : { categoria_id: categoryId }),
      confidence: {
        ...(amountCandidate === null || !amountAnswer
          ? {}
          : { amount: amountAnswer.confidence }),
        ...(date === null || !dateAnswer
          ? {}
          : { date: dateAnswer.confidence }),
        ...(vat === undefined || !vatAnswer
          ? {}
          : { vat: vatAnswer.confidence }),
        ...(categoryId === undefined || !categoryAnswer
          ? {}
          : { category: categoryAnswer.confidence }),
      },
    };
  } catch (error: unknown) {
    log.warn(
      { error: error instanceof Error ? error.message : String(error) },
      "Jev expense extraction failed; using deterministic candidates",
    );
    return fallback(hints);
  }
}
