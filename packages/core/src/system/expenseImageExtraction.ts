import type { ExpenseSupportDraft } from "../atoms/expenseSupport.js";

export const EXPENSE_IMAGE_EXTRACTION_ERROR = "provider_image_extraction_unavailable" as const;

export interface ExpenseImageExtractionResult {
  draft: ExpenseSupportDraft;
  provider: "typesafe";
  model: "jev-latest";
}

/**
 * Capability gate for receipt extraction. The installed SDK (0.6.0) does not
 * expose image(), and System One Choice cannot produce arbitrary receipt text.
 * Keep this boundary explicit until an approved image-capable SDK and OCR/value
 * source are available. Never turn this failure into a guessed expense draft.
 */
export class ExpenseImageExtractionUnavailableError extends Error {
  readonly code = EXPENSE_IMAGE_EXTRACTION_ERROR;
  readonly retryable = false;

  constructor() {
    super("La extracción de imágenes de gastos no está disponible en el proveedor configurado");
    this.name = "ExpenseImageExtractionUnavailableError";
  }
}

export function expenseImageExtractionCapability(): {
  available: false;
  provider: "typesafe";
  model: "jev-latest";
  reason: typeof EXPENSE_IMAGE_EXTRACTION_ERROR;
} {
  return {
    available: false,
    provider: "typesafe",
    model: "jev-latest",
    reason: EXPENSE_IMAGE_EXTRACTION_ERROR,
  };
}

export async function extractExpenseDraft(
  _bytes: Uint8Array,
): Promise<ExpenseImageExtractionResult> {
  throw new ExpenseImageExtractionUnavailableError();
}
