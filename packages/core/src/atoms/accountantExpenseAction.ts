import { extractCliente, type ClienteRef } from "./clienteExtraction.js";
import {
  extractExpenseConcept,
  hasExpenseRegistrationIntent,
  type ExtractedExpenseDraft,
} from "./expenseExtraction.js";

export interface AccountantExpenseAction {
  readonly version: 1;
  readonly kind: "expense_registration";
  readonly status: "client_required" | "form_ready";
  readonly suggested_client?: ClienteRef;
  readonly extracted: ExtractedExpenseDraft;
}

/** Construye una acción de UI a partir del mensaje y de clientes autenticados. */
export function buildAccountantExpenseAction(
  message: string,
  clientes: readonly ClienteRef[],
  extracted: ExtractedExpenseDraft,
): AccountantExpenseAction | null {
  if (!hasExpenseRegistrationIntent(message)) return null;
  const tenantId = extractCliente(message, clientes);
  const suggestedClient = clientes.find(
    (client) => client.tenant_id === tenantId,
  );
  const concepto =
    extracted.concepto ?? extractExpenseConcept(message, clientes);
  const enriched = concepto ? { ...extracted, concepto } : extracted;
  return {
    version: 1,
    kind: "expense_registration",
    status: suggestedClient ? "form_ready" : "client_required",
    ...(suggestedClient ? { suggested_client: suggestedClient } : {}),
    extracted: enriched,
  };
}
