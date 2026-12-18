import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  choice,
  noul,
  TypeSafeClient,
} from "../packages/core/node_modules/@typesafe-ai/sdk/dist/index.mjs";
import { buildJevToolCatalog } from "../packages/core/src/config/toolCatalog.js";
import { LEDGER_ACCOUNTANT_CELL } from "../packages/core/src/config/ledgerCellTypes.js";

type Expected =
  | { readonly kind: "tool"; readonly tool: string }
  | { readonly kind: "clarify" }
  | { readonly kind: "none" };

interface Case {
  readonly name: string;
  readonly message: string;
  readonly expected: Expected;
}

const CASES: readonly Case[] = [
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

function loadApiKey(): string | undefined {
  if (process.env.TYPESAFE_API_KEY) return process.env.TYPESAFE_API_KEY;
  try {
    const envPath = fileURLToPath(new URL("../.env", import.meta.url));
    const env = readFileSync(envPath, "utf8");
    const match = /^\s*TYPESAFE_API_KEY\s*=\s*(['"]?)([^'"\r\n]*)\1\s*$/m.exec(
      env,
    );
    return match?.[2]?.trim() || undefined;
  } catch {
    return undefined;
  }
}

function expectedText(expected: Expected): string {
  if (expected.kind === "tool") return expected.tool;
  return expected.kind;
}

async function main(): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    throw new Error(
      "TYPESAFE_API_KEY no está configurada en el entorno ni en .env",
    );
  }

  const catalog = buildJevToolCatalog([LEDGER_ACCOUNTANT_CELL]);
  const client = new TypeSafeClient({
    apiKey,
    defaultModel: "jev-latest",
    logLevel: "warn",
    timeout: 5000,
  });

  let failures = 0;
  for (const testCase of CASES) {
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

    if (primaryConfidence >= 0.7) {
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

    const passed =
      testCase.expected.kind === "tool"
        ? primaryStep === testCase.expected.tool && primaryConfidence >= 0.7
        : primaryConfidence < 0.7;

    if (!passed) failures += 1;
    console.log(
      JSON.stringify({
        name: testCase.name,
        message: testCase.message,
        expected: expectedText(testCase.expected),
        primaryStep,
        primaryConfidence,
        primaryProbabilities: primary.probabilities,
        isMultiStep,
        nextStep,
        nextConfidence,
        nextProbabilities,
        pass: passed,
      }),
    );
  }

  if (failures > 0) {
    throw new Error(`${failures} caso(s) no coincidieron con la expectativa`);
  }
}

await main();
