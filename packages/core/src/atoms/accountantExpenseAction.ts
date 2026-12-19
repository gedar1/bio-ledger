import { extractCliente, type ClienteRef } from "./clienteExtraction.js";
import {
  detectExpenseDraftControls,
  hasExpenseRegistrationIntent,
  type ExtractedExpenseDraft,
} from "./expenseExtraction.js";

export interface AccountantExpenseAction {
  readonly version: 1;
  readonly kind: "expense_registration";
  readonly status: "client_required" | "form_ready";
  readonly suggested_client?: ClienteRef;
  readonly pending_controls: {
    readonly client: boolean;
    readonly vat: boolean;
    readonly category: boolean;
  };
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
  const pendingControls = detectExpenseDraftControls(message);
  return {
    version: 1,
    kind: "expense_registration",
    status: suggestedClient ? "form_ready" : "client_required",
    pending_controls: {
      ...pendingControls,
      category:
        pendingControls.category || extracted.categoria_id !== undefined,
    },
    ...(suggestedClient ? { suggested_client: suggestedClient } : {}),
    extracted,
  };
}
