import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runLedgerJevEvaluation } from "../packages/core/src/system/ledgerJevEvaluation.js";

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

const apiKey = loadApiKey();
if (!apiKey) {
  throw new Error(
    "TYPESAFE_API_KEY no está configurada en el entorno ni en .env",
  );
}
process.env.TYPESAFE_API_KEY = apiKey;

const evaluation = await runLedgerJevEvaluation();
for (const testCase of evaluation.cases) {
  console.log(JSON.stringify(testCase));
}
if (evaluation.failures > 0) {
  throw new Error(
    `${evaluation.failures} caso(s) no coincidieron con la expectativa`,
  );
}
