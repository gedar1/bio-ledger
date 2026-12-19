import type {
  ExpenseSupportActionInput,
  ExpenseSupportApiResult,
  ExpenseSupportConfirmationResult,
  ExpenseSupportDownloadResult,
  ExpenseSupportExtractionResult,
  ExpenseSupportMimeType,
  ExpenseSupportUploadInput,
} from "./types/expenseSupport";

export interface ApiError {
  status: number;
  code: string;
  message: string;
}

export class ApiRequestError extends Error {
  readonly info: ApiError;

  constructor(info: ApiError) {
    super(info.message);
    this.info = info;
  }
}

type Envelope<T> =
  | { success: true; data: T }
  | { success: false; error: { code: string; message: string } };

/** POST a /api/<route>. La API responde siempre con POST para estas rutas. */
export async function apiPost<T>(
  route: string,
  body: unknown,
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`/api/${route}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body ?? {}),
  });

  let payload: Envelope<T> | null = null;
  try {
    payload = (await response.json()) as Envelope<T>;
  } catch {
    payload = null;
  }

  // Algunas rutas (p. ej. chat) responden el cuerpo directo, sin sobre de éxito.
  if (
    response.ok &&
    payload &&
    typeof payload === "object" &&
    !("success" in payload)
  ) {
    return payload as unknown as T;
  }

  if (!response.ok || !payload || payload.success !== true) {
    const error =
      payload && payload.success === false ? payload.error : undefined;
    throw new ApiRequestError({
      status: response.status,
      code: error?.code ?? "HTTP_ERROR",
      message: error?.message ?? "",
    });
  }
  return payload.data;
}

type ExpenseSupportRole = "client" | "accountant";

function supportRoute(role: ExpenseSupportRole, action: string): string {
  return role === "accountant"
    ? `ledger/accountant/expenses/support/${action}`
    : `ledger/expenses/support/${action}`;
}

function withTenant(
  role: ExpenseSupportRole,
  tenantId: string | undefined,
  body: object,
): object {
  return role === "accountant" && tenantId
    ? { tenant_id: tenantId, ...body }
    : body;
}

export function uploadExpenseSupport(
  token: string,
  role: ExpenseSupportRole,
  input: ExpenseSupportUploadInput,
  tenantId?: string,
): Promise<ExpenseSupportApiResult> {
  return apiPost<ExpenseSupportApiResult>(
    supportRoute(role, "upload"),
    withTenant(role, tenantId, input),
    token,
  );
}

export function extractExpenseSupport(
  token: string,
  role: ExpenseSupportRole,
  supportId: number,
  tenantId?: string,
): Promise<ExpenseSupportExtractionResult> {
  return apiPost<ExpenseSupportExtractionResult>(
    supportRoute(role, "extract"),
    withTenant(role, tenantId, { support_id: supportId }),
    token,
  );
}

export function confirmExpenseSupport(
  token: string,
  role: ExpenseSupportRole,
  input: ExpenseSupportActionInput,
  tenantId?: string,
): Promise<ExpenseSupportConfirmationResult> {
  return apiPost<ExpenseSupportConfirmationResult>(
    supportRoute(role, "confirm"),
    withTenant(role, tenantId, input),
    token,
  );
}

export function downloadExpenseSupport(
  token: string,
  role: ExpenseSupportRole,
  supportId: number,
  tenantId?: string,
): Promise<ExpenseSupportDownloadResult> {
  return apiPost<ExpenseSupportDownloadResult>(
    supportRoute(role, "download"),
    withTenant(role, tenantId, { support_id: supportId }),
    token,
  );
}

export type { ExpenseSupportMimeType };
