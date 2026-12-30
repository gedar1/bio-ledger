export type ExpenseSupportMimeType = "image/png" | "image/jpeg";

export type ExpenseSupportStatus =
  | "UPLOADED"
  | "EXTRACTION_UNAVAILABLE"
  | "DRAFT_READY"
  | "CONFIRMED";

export interface ExpenseSupportDraft {
  fecha: string | null;
  importe_cents: number | null;
  tasa_btw: 0 | 9 | 21 | null;
  concepto: string | null;
  categoria_id: number | null;
  confidence: number | null;
}

export interface ExpenseSupport {
  id: number;
  gasto_id: number;
  filename: string | null;
  mime_type: ExpenseSupportMimeType;
  byte_size: number;
  width: number;
  height: number;
  sha256: string;
  uploaded_by: "ACCOUNTANT" | "CLIENT";
  uploaded_en: string;
  draft: ExpenseSupportDraft | null;
  status: ExpenseSupportStatus;
  extraction_error: string | null;
  confirmed_by: string | null;
  confirmed_en: string | null;
}

export interface ExpenseSupportExtraction {
  draft: ExpenseSupportDraft;
  provider: "typesafe";
  model: "jev-latest";
}

export interface ExpenseSupportUploadInput {
  expense_id: number;
  filename?: string;
  mime_type?: ExpenseSupportMimeType;
  content_base64: string;
}

export interface ExpenseSupportActionInput {
  support_id: number;
  draft: ExpenseSupportConfirmationDraft;
}

export interface ExpenseSupportConfirmationDraft {
  fecha: string;
  importe_cents: number;
  tasa_btw: 0 | 9 | 21;
  concepto: string;
  categoria_id: number;
  confidence: number | null;
}

export interface ExpenseSupportApiResult {
  support: ExpenseSupport;
  tenant_id?: string;
}

export interface ExpenseSupportExtractionResult extends ExpenseSupportApiResult {
  extraction: ExpenseSupportExtraction;
}

export interface ExpenseSupportDownloadResult extends ExpenseSupportApiResult {
  content_base64: string;
}

export interface ExpenseSupportConfirmationResult extends ExpenseSupportApiResult {
  expense: {
    id: number;
    estado: "PENDIENTE" | "APROBADO" | "RECHAZADO" | "ANULADO";
  };
}

export const MAX_EXPENSE_SUPPORT_BYTES = 8 * 1024 * 1024;
