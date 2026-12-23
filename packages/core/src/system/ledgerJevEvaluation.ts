import { choice, noul, TypeSafeClient } from "@typesafe-ai/sdk";
import { BioCoreError } from "../errors.js";
import { buildJevToolCatalog } from "../config/toolCatalog.js";
import {
  LEDGER_ACCOUNTANT_CELL,
  LEDGER_CLIENT_CELL,
} from "../config/ledgerCellTypes.js";

export type LedgerJevProfile = "ledger-contador" | "ledger-cliente";

export type LedgerJevExpectation =
  | { readonly kind: "tool"; readonly tool: string }
  | { readonly kind: "clarify" }
  | { readonly kind: "none" };

export interface LedgerJevCaseInput {
  readonly name: string;
  readonly message: string;
  readonly expected: string;
}

export interface LedgerJevCaseResult {
  readonly name: string;
  readonly message: string;
  readonly expected: string;
  readonly primaryStep: string;
  readonly primaryConfidence: number;
  readonly primaryProbabilities: Readonly<Record<string, number>>;
  readonly isMultiStep: number;
  readonly nextStep?: string;
  readonly nextConfidence?: number;
  readonly nextProbabilities?: Readonly<Record<string, number>>;
  readonly pass: boolean;
}

export interface LedgerJevCatalogAddition {
  readonly name: string;
  readonly description: string;
}
export interface LedgerJevEvaluation {
  readonly model: string;
  readonly threshold: number;
  readonly toolCount: number;
  readonly cases: readonly LedgerJevCaseResult[];
  readonly failures: number;
}

interface LedgerJevCase {
  readonly name: string;
  readonly message: string;
  readonly expected: LedgerJevExpectation;
}

const ACCOUNTANT_JEV_CASES: readonly LedgerJevCase[] = [
  {
    name: "annual statement with explicit year",
    message: "Dame el balance anual de cliente-vivo para 2026",
    expected: { kind: "tool", tool: "get_client_annual_statement" },
  },
  {
    name: "monthly annual evolution with explicit year",
    message: "Muéstrame los totales mensuales de cliente-vivo para 2026",
    expected: { kind: "tool", tool: "get_client_monthly_totals" },
  },
  {
    name: "category totals with explicit period",
    message: "Cuánto gastó cliente-vivo por categoría en marzo de 2026",
    expected: { kind: "tool", tool: "get_client_category_totals" },
  },
  {
    name: "largest expense with explicit period",
    message: "Cuál fue el gasto más caro de cliente-vivo en marzo de 2026",
    expected: { kind: "tool", tool: "get_client_largest_expense" },
  },
  {
    name: "statement with explicit period",
    message: "Dame el estado de cuenta de cliente-vivo de marzo de 2026",
    expected: { kind: "tool", tool: "get_client_statement" },
  },
  {
    name: "balance without period",
    message: "Cuál es el balance de gastos de cliente-vivo",
    expected: { kind: "clarify" },
  },
  {
    name: "unsupported write request",
    message: "Registra un gasto para cliente-vivo",
    expected: { kind: "none" },
  },
];

const CLIENT_JEV_CASES: readonly LedgerJevCase[] = [
  {
    name: "monthly annual evolution with explicit year",
    message: "Muéstrame mis totales mensuales para 2026",
    expected: { kind: "tool", tool: "get_my_monthly_totals" },
  },
  {
    name: "category totals with explicit period",
    message: "Cuánto gasté por categoría en marzo de 2026",
    expected: { kind: "tool", tool: "get_my_category_totals" },
  },
  {
    name: "largest expense with explicit period",
    message: "Cuál fue mi gasto más caro en marzo de 2026",
    expected: { kind: "tool", tool: "get_my_largest_expense" },
  },
  {
    name: "statement with explicit period",
    message: "Dame mi estado de cuenta de marzo de 2026",
    expected: { kind: "tool", tool: "get_my_statement" },
  },
  {
    name: "balance without period",
    message: "Cuál es mi balance de gastos",
    expected: { kind: "clarify" },
  },
  {
    name: "unsupported write request",
    message: "Registra un gasto",
    expected: { kind: "none" },
  },
];

function casesFromInput(
  inputs: readonly LedgerJevCaseInput[],
): LedgerJevCase[] {
  return inputs.map((input) => ({
    name: input.name,
    message: input.message,
    expected:
      input.expected === "clarify"
        ? { kind: "clarify" }
        : input.expected === "none"
          ? { kind: "none" }
          : { kind: "tool", tool: input.expected },
  }));
}

const PROFILE_CELLS: Record<LedgerJevProfile, readonly string[]> = {
  "ledger-contador": [LEDGER_ACCOUNTANT_CELL],
  "ledger-cliente": [LEDGER_CLIENT_CELL],
};

const THRESHOLD = 0.7;
const MODEL = "jev-latest";

function isExpected(
  expected: LedgerJevExpectation,
  primaryStep: string,
  primaryConfidence: number,
): boolean {
  if (expected.kind === "tool") {
    return primaryStep === expected.tool && primaryConfidence >= THRESHOLD;
  }
  return primaryConfidence < THRESHOLD;
}

export function getLedgerJevCatalog(
  profile: LedgerJevProfile = "ledger-contador",
): Record<string, string> {
  return buildJevToolCatalog(PROFILE_CELLS[profile]);
}

function applyCatalogOverrides(
  catalog: Record<string, string>,
  overrides: Readonly<Record<string, string>>,
  additions: readonly LedgerJevCatalogAddition[],
): Record<string, string> {
  const unknown = Object.keys(overrides).filter(
    (name) => !Object.hasOwn(catalog, name),
  );
  if (unknown.length > 0) {
    throw new BioCoreError(
      `Herramientas no disponibles en el catálogo: ${unknown.join(", ")}`,
      "JEV_CATALOG_OVERRIDE_INVALID",
      { tools: unknown },
    );
  }
  const next = { ...catalog, ...overrides };
  for (const addition of additions) {
    if (!/^[a-z][a-z0-9_]{1,63}$/.test(addition.name)) {
      throw new BioCoreError(
        `Nombre de tool candidata inválido: ${addition.name}`,
        "JEV_CATALOG_CANDIDATE_INVALID",
      );
    }
    if (Object.hasOwn(next, addition.name)) {
      throw new BioCoreError(
        `La tool candidata ya existe en el catálogo: ${addition.name}`,
        "JEV_CATALOG_CANDIDATE_DUPLICATE",
      );
    }
    next[addition.name] = addition.description;
  }
  return next;
}

export async function runLedgerJevEvaluation(
  catalogOverrides: Readonly<Record<string, string>> = {},
  profile: LedgerJevProfile = "ledger-contador",
  catalogAdditions: readonly LedgerJevCatalogAddition[] = [],
  customCases?: readonly LedgerJevCaseInput[],
): Promise<LedgerJevEvaluation> {
  if (!process.env.TYPESAFE_API_KEY) {
    throw new BioCoreError(
      "TYPESAFE_API_KEY no está configurada",
      "JEV_EVALUATION_NOT_CONFIGURED",
    );
  }

  const catalog = applyCatalogOverrides(
    getLedgerJevCatalog(profile),
    catalogOverrides,
    catalogAdditions,
  );
  const testCases = customCases
    ? casesFromInput(customCases)
    : profile === "ledger-cliente"
      ? CLIENT_JEV_CASES
      : ACCOUNTANT_JEV_CASES;
  const client = new TypeSafeClient({
    apiKey: process.env.TYPESAFE_API_KEY,
    defaultModel: MODEL,
    logLevel: "warn",
    timeout: 5000,
  });
  const cases: LedgerJevCaseResult[] = [];

  for (const testCase of testCases) {
    const first = await client.systemOne({
      state: testCase.message,
      questions: {
        reflexes_anatomic: choice(
          "¿Cuál es el PRIMER paso para resolver la intención del usuario?",
          catalog,
        ),
        is_multi_step: noul(
          "¿Requiere múltiples pasos para resolver la intención?",
          {
            true: "Se necesitan varias herramientas en secuencia",
            false: "Una sola herramienta resuelve todo",
          },
        ),
      },
    });

    const primary = first.answers.reflexes_anatomic;
    const primaryStep = primary.choice;
    const primaryConfidence = primary.confidence;
    const isMultiStep = first.answers.is_multi_step.noul;
    let nextStep: string | undefined;
    let nextConfidence: number | undefined;
    let nextProbabilities: Readonly<Record<string, number>> | undefined;

    if (primaryConfidence >= THRESHOLD) {
      const nextCriteria = { ...catalog };
      delete nextCriteria[primaryStep];
      nextCriteria.ninguno =
        "No hace falta otra herramienta: la tarea termina con el primer paso";
      const second = await client.systemOne({
        state: { message: testCase.message, first_step: primaryStep },
        questions: {
          next_step: choice(
            "Dado el primer paso ya elegido, ¿cuál es el SIGUIENTE paso para completar la intención? Elige ninguno si la tarea termina ahí.",
            nextCriteria,
          ),
        },
      });
      nextStep =
        second.answers.next_step.choice === "ninguno"
          ? undefined
          : second.answers.next_step.choice;
      nextConfidence = second.answers.next_step.confidence;
      nextProbabilities = second.answers.next_step.probabilities;
    }

    cases.push({
      name: testCase.name,
      message: testCase.message,
      expected:
        testCase.expected.kind === "tool"
          ? testCase.expected.tool
          : testCase.expected.kind,
      primaryStep,
      primaryConfidence,
      primaryProbabilities: primary.probabilities,
      isMultiStep,
      ...(nextStep ? { nextStep } : {}),
      ...(nextConfidence !== undefined ? { nextConfidence } : {}),
      ...(nextProbabilities ? { nextProbabilities } : {}),
      pass: isExpected(testCase.expected, primaryStep, primaryConfidence),
    });
  }

  return {
    model: MODEL,
    threshold: THRESHOLD,
    toolCount: Object.keys(catalog).length,
    cases,
    failures: cases.filter((testCase) => !testCase.pass).length,
  };
}

export interface LedgerJevQuestionResult {
  readonly model: string;
  readonly profile: LedgerJevProfile;
  readonly message: string;
  readonly primaryStep: string;
  readonly primaryConfidence: number;
  readonly primaryProbabilities: Readonly<Record<string, number>>;
  readonly isMultiStep: number;
  readonly nextStep?: string;
  readonly nextConfidence?: number;
  readonly nextProbabilities?: Readonly<Record<string, number>>;
}

export async function runLedgerJevQuestion(
  message: string,
  catalogOverrides: Readonly<Record<string, string>> = {},
  profile: LedgerJevProfile = "ledger-contador",
  catalogAdditions: readonly LedgerJevCatalogAddition[] = [],
): Promise<LedgerJevQuestionResult> {
  if (!process.env.TYPESAFE_API_KEY) {
    throw new BioCoreError(
      "TYPESAFE_API_KEY no está configurada",
      "JEV_EVALUATION_NOT_CONFIGURED",
    );
  }

  const catalog = applyCatalogOverrides(
    getLedgerJevCatalog(profile),
    catalogOverrides,
    catalogAdditions,
  );
  const client = new TypeSafeClient({
    apiKey: process.env.TYPESAFE_API_KEY,
    defaultModel: MODEL,
    logLevel: "warn",
    timeout: 5000,
  });
  const first = await client.systemOne({
    state: message,
    questions: {
      reflexes_anatomic: choice(
        "¿Cuál es el PRIMER paso para resolver la intención del usuario?",
        catalog,
      ),
      is_multi_step: noul(
        "¿Requiere múltiples pasos para resolver la intención?",
        {
          true: "Se necesitan varias herramientas en secuencia",
          false: "Una sola herramienta resuelve todo",
        },
      ),
    },
  });

  const primary = first.answers.reflexes_anatomic;
  const result: LedgerJevQuestionResult = {
    model: MODEL,
    profile,
    message,
    primaryStep: primary.choice,
    primaryConfidence: primary.confidence,
    primaryProbabilities: primary.probabilities,
    isMultiStep: first.answers.is_multi_step.noul,
  };
  if (primary.confidence < THRESHOLD) return result;

  const nextCriteria = { ...catalog };
  delete nextCriteria[primary.choice];
  nextCriteria.ninguno =
    "No hace falta otra herramienta: la tarea termina con el primer paso";
  const second = await client.systemOne({
    state: { message, first_step: primary.choice },
    questions: {
      next_step: choice(
        "Dado el primer paso ya elegido, ¿cuál es el SIGUIENTE paso para completar la intención? Elige ninguno si la tarea termina ahí.",
        nextCriteria,
      ),
    },
  });
  const nextStep = second.answers.next_step.choice;
  return {
    ...result,
    ...(nextStep !== "ninguno" ? { nextStep } : {}),
    nextConfidence: second.answers.next_step.confidence,
    nextProbabilities: second.answers.next_step.probabilities,
  };
}
