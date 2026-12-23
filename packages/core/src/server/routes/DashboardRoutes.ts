import { z } from "zod";
import { getDefaultProfile } from "../../config/profileRegistry.js";
import { HealthServer } from "../HealthServer.js";
import type { TenantManager } from "../TenantManager.js";
import { summarizeToolResult } from "../../atoms/toolResultFormatter.js";
import { resolveRequestAuth } from "../middleware/tenantAuth.js";
import {
  resolveTenantAccess,
  resolvePlatformAccess,
} from "../middleware/requestAccess.js";
import { chatProfileFor } from "../middleware/requestAccess.js";
import type { TenantAuthService } from "../services/TenantAuthService.js";
import { AccountantOverviewService } from "../services/AccountantOverviewService.js";
import { AccountantAuthService } from "../services/AccountantAuthService.js";
import { LEDGER_ACCOUNTANT_PROFILE } from "../../atoms/chatProfiles.js";
import {
  clientsContextText,
  tenantScopeGuard,
} from "../../atoms/accountantScope.js";
import { hasExpenseRegistrationIntent } from "../../atoms/expenseExtraction.js";
import { buildAccountantExpenseAction } from "../../atoms/accountantExpenseAction.js";
import { extractExpenseDraft } from "../../system/expenseExtraction.js";
import {
  getLedgerJevCatalog,
  runLedgerJevEvaluation,
  runLedgerJevQuestion,
  type LedgerJevCaseInput,
} from "../../system/ledgerJevEvaluation.js";
import {
  getDeploymentMode,
  getSingleTenantId,
} from "../../config/deploymentMode.js";

const DevJevEvaluationInputSchema = z.object({
  profile: z
    .enum(["ledger-contador", "ledger-cliente"])
    .default("ledger-contador"),
  message: z.string().trim().min(1).max(2000).optional(),
  catalogOverrides: z.record(z.string().min(1).max(4000)).default({}),
  catalogAdditions: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
        description: z.string().trim().min(1).max(4000),
      }),
    )
    .max(1)
    .default([]),
  cases: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        message: z.string().trim().min(1).max(2000),
        expected: z.string().trim().min(1).max(120),
      }),
    )
    .max(30)
    .optional(),
});
const ExpenseDraftInputSchema = z.object({
  message: z.string().trim().min(1),
  categories: z
    .array(
      z.object({
        id: z.number().int().positive(),
        nombre: z.string().min(1).max(200),
      }),
    )
    .max(100)
    .default([]),
});

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Resolves the effective tenant_id for a request.
 *
 * In "single" deployment mode there is only one tenant: it always resolves to
 * TENANT_ID and ignores any tenantId sent by the client.
 *
 * Priority (studio):
 * 1. If _authHeader is present and resolves to a tenant_jwt, use that tenant_id.
 * 2. Otherwise, fall back to body.tenantId (backward compat with API_SECRET auth).
 * 3. Default to "default" if nothing is specified.
 */
function resolveTenantId(
  params: Record<string, unknown>,
  tenantAuthService?: TenantAuthService,
): string {
  if (getDeploymentMode() === "single") {
    return getSingleTenantId();
  }

  const authHeader = params._authHeader as string | undefined;

  if (authHeader && tenantAuthService) {
    const ctx = resolveRequestAuth(authHeader, tenantAuthService);
    if (!("error" in ctx) && ctx.auth_type === "tenant_jwt") {
      return ctx.tenant_id;
    }
  }

  // Fallback to body param (backward compat with API_SECRET or Platform JWT)
  return (params.tenantId as string) || "default";
}

/**
 * Rutas del dashboard: tools, perf, history, tenants.
 * Proveen datos de observabilidad sobre el estado del sistema.
 */
export function setupDashboardRoutes(
  health: HealthServer,
  tenantManager: TenantManager,
  tenantAuthService?: TenantAuthService,
  dataDir: string = "./data",
): void {
  const accountantOverview = new AccountantOverviewService(dataDir);
  health.registerData("tools", async (body?: any) => {
    const tenantId = resolveTenantId(body || {}, tenantAuthService);
    try {
      const tenant = await tenantManager.getTenant(tenantId);
      return await tenant.cortex.getUnifiedTools();
    } catch {
      return [];
    }
  });

  health.registerData("perf", async (body?: any) => {
    const tenantId = resolveTenantId(body || {}, tenantAuthService);
    try {
      const tenant = await tenantManager.getTenant(tenantId);
      return tenant.cortex.getPerfSummary();
    } catch {
      return {};
    }
  });

  // El historial de chat es privado: solo el propio tenant (JWT de tenant) puede leerlo.
  // No se usa body.tenantId ni tokens de plataforma/API_SECRET, para que un admin
  // o un token compartido no lean conversaciones de otros clientes.
  health.registerData("history", async (body?: any) => {
    const authHeader = body?._authHeader as string | undefined;
    const ctx =
      authHeader && tenantAuthService
        ? resolveRequestAuth(authHeader, tenantAuthService)
        : null;

    if (!ctx || "error" in ctx || ctx.auth_type !== "tenant_jwt") {
      return {
        error: "Historial privado: requiere token de tenant",
        code: "ACCESS_DENIED",
        messages: [],
        count: 0,
      };
    }

    const tenantId = ctx.tenant_id;
    try {
      const tenant = await tenantManager.getTenant(tenantId);
      const messages = tenant.cortex.getHistory();
      return {
        tenantId,
        sessionId: tenant.cortex.getSessionId(),
        messages,
        count: messages.length,
      };
    } catch {
      return { tenantId, messages: [], count: 0 };
    }
  });

  // Lista de clientes: solo en modo studio y solo para super admin de plataforma
  // o para la API key del despliegue (api_secret). Nunca sin credenciales.
  health.registerData("tenants", async (body?: any) => {
    if (getDeploymentMode() === "single") {
      return { tenants: [], total: 0 };
    }

    const access = resolvePlatformAccess(body || {});
    if (!access.ok) {
      return {
        error: "Lista de clientes requiere credenciales de plataforma",
        code: access.code,
        tenants: [],
        total: 0,
      };
    }

    return { tenants: tenantManager.listTenants(), total: tenantManager.size };
  });

  health.registerData("chat", async (body?: any) => {
    const access = resolveTenantAccess(body || {}, tenantAuthService);
    if (!access.ok) return { error: access.error, code: access.code };
    if (!body?.message) return { error: "message requerido" };
    const tenantId = access.tenantId;
    try {
      const result = await tenantManager.chatWithView(
        tenantId,
        body.message,
        chatProfileFor(body || {}, tenantAuthService),
      );
      return { tenantId, response: result.text, view: result.view };
    } catch (error: any) {
      return { tenantId, error: error.message };
    }
  });

  // ─── Perfil del tenant ──────────────────────────────────────────────────
  // ─── Chat del contador ──────────────────────────────────────────────────
  // Una sesión por cuenta de contador, con el perfil ledger-contador. Cada herramienta recibe
  // el tenantId del cliente; el validador del turno solo deja pasar clientes de esta cuenta.
  health.registerData("accountant/chat", async (body?: any) => {
    const header = body?._authHeader;
    if (
      !tenantAuthService ||
      typeof header !== "string" ||
      !header.startsWith("Bearer ")
    ) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const claims = AccountantAuthService.verifyToken(header.slice(7));
    if (!claims) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    if (typeof body?.message !== "string" || !body.message.trim()) {
      return { error: "message requerido" };
    }
    const clients = tenantAuthService.clientsOwnedBy(claims.account_id);
    const sessionId = `contador-${claims.account_id}`;
    try {
      const input = ExpenseDraftInputSchema.safeParse({
        message: body.message,
        categories: body.categories ?? [],
      });
      const categories = input.success ? input.data.categories : [];
      const action = hasExpenseRegistrationIntent(body.message)
        ? buildAccountantExpenseAction(
            body.message,
            clients,
            await extractExpenseDraft(body.message, categories),
          )
        : null;
      const result = await tenantManager.chatWithView(
        sessionId,
        body.message,
        LEDGER_ACCOUNTANT_PROFILE,
        {
          toolGuard: tenantScopeGuard(clients.map((c) => c.tenant_id)),
          turnContext: clientsContextText(clients),
          clientes: clients,
          ...(action
            ? {
                responseOverride:
                  "He preparado el registro del gasto. Revisa los datos y confirma el formulario.",
              }
            : {}),
        },
      );
      return {
        response: result.text,
        view: action ? null : result.view,
        ...(action ? { action } : {}),
      };
    } catch (error: any) {
      return { error: error.message };
    }
  });

  health.registerData("dev/jev-catalog", async (body?: unknown) => {
    if (process.env.NODE_ENV === "production") {
      return { error: "Developer tools disabled in production" };
    }
    const profile = z
      .enum(["ledger-contador", "ledger-cliente"])
      .parse(
        (body as { profile?: unknown } | undefined)?.profile ??
          "ledger-contador",
      );
    return { catalog: getLedgerJevCatalog(profile) };
  });

  health.registerData("dev/jev-evaluation", async (body?: unknown) => {
    if (process.env.NODE_ENV === "production") {
      return { error: "Developer tools disabled in production" };
    }
    try {
      const input = DevJevEvaluationInputSchema.parse(body ?? {});
      if (input.message) {
        return await runLedgerJevQuestion(
          input.message,
          input.catalogOverrides,
          input.profile,
          input.catalogAdditions,
        );
      }
      return await runLedgerJevEvaluation(
        input.catalogOverrides,
        input.profile,
        input.catalogAdditions,
        input.cases as readonly LedgerJevCaseInput[] | undefined,
      );
    } catch (error: unknown) {
      return {
        error: error instanceof Error ? error.message : "Jev evaluation failed",
      };
    }
  });

  health.registerData("accountant/expense-draft", async (body?: any) => {
    const header = body?._authHeader;
    if (
      !tenantAuthService ||
      typeof header !== "string" ||
      !header.startsWith("Bearer ")
    ) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const claims = AccountantAuthService.verifyToken(header.slice(7));
    if (!claims) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    if (typeof body?.message !== "string" || !body.message.trim()) {
      return { action: null };
    }
    const clients = tenantAuthService.clientsOwnedBy(claims.account_id);
    const input = ExpenseDraftInputSchema.safeParse({
      message: body.message,
      categories: body.categories ?? [],
    });
    const categories = input.success ? input.data.categories : [];
    const action = hasExpenseRegistrationIntent(body.message)
      ? buildAccountantExpenseAction(
          body.message,
          clients,
          await extractExpenseDraft(body.message, categories),
        )
      : null;
    return { action };
  });

  health.registerData("accountant/overview", async (body?: any) => {
    const header = body?._authHeader;
    if (
      !tenantAuthService ||
      typeof header !== "string" ||
      !header.startsWith("Bearer ")
    ) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const claims = AccountantAuthService.verifyToken(header.slice(7));
    if (!claims) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const clients = tenantAuthService.clientsOwnedBy(claims.account_id);
    return { overview: await accountantOverview.getOverview(clients) };
  });

  health.registerData("accountant/pending-expenses", async (body?: unknown) => {
    const header =
      typeof body === "object" && body !== null && "_authHeader" in body
        ? (body as { _authHeader?: unknown })._authHeader
        : undefined;
    if (
      !tenantAuthService ||
      typeof header !== "string" ||
      !header.startsWith("Bearer ")
    ) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const claims = AccountantAuthService.verifyToken(header.slice(7));
    if (!claims) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const clients = tenantAuthService.clientsOwnedBy(claims.account_id);
    const requestedTenantId =
      typeof body === "object" && body !== null && "tenant_id" in body
        ? (body as { tenant_id?: unknown }).tenant_id
        : undefined;
    const withoutSupportOnly =
      typeof body === "object" && body !== null && "without_support" in body
        ? (body as { without_support?: unknown }).without_support === true
        : false;
    const scopedClients =
      typeof requestedTenantId === "string"
        ? clients.filter((client) => client.tenant_id === requestedTenantId)
        : clients;
    if (typeof requestedTenantId === "string" && scopedClients.length === 0) {
      return {
        error: "Cliente no pertenece a esta cuenta",
        code: "TENANT_NOT_FOUND",
      };
    }
    return accountantOverview.getPendingExpenses(
      scopedClients,
      withoutSupportOnly,
    );
  });

  health.registerData(
    "accountant/approved-expenses",
    async (body?: unknown) => {
      const header =
        typeof body === "object" && body !== null && "_authHeader" in body
          ? (body as { _authHeader?: unknown })._authHeader
          : undefined;
      if (
        !tenantAuthService ||
        typeof header !== "string" ||
        !header.startsWith("Bearer ")
      ) {
        return {
          error: "Token de contador no válido",
          code: "AUTH_INVALID_TOKEN",
        };
      }
      const claims = AccountantAuthService.verifyToken(header.slice(7));
      if (!claims) {
        return {
          error: "Token de contador no válido",
          code: "AUTH_INVALID_TOKEN",
        };
      }
      const clients = tenantAuthService.clientsOwnedBy(claims.account_id);
      const requestedTenantId =
        typeof body === "object" && body !== null && "tenant_id" in body
          ? (body as { tenant_id?: unknown }).tenant_id
          : undefined;
      const scopedClients =
        typeof requestedTenantId === "string"
          ? clients.filter((client) => client.tenant_id === requestedTenantId)
          : clients;
      if (typeof requestedTenantId === "string" && scopedClients.length === 0) {
        return {
          error: "Cliente no pertenece a esta cuenta",
          code: "TENANT_NOT_FOUND",
        };
      }
      return accountantOverview.getApprovedExpenses(scopedClients);
    },
  );

  health.registerData("accountant/client-overview", async (body?: any) => {
    const header = body?._authHeader;
    if (
      !tenantAuthService ||
      typeof header !== "string" ||
      !header.startsWith("Bearer ")
    ) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const claims = AccountantAuthService.verifyToken(header.slice(7));
    if (!claims) {
      return {
        error: "Token de contador no válido",
        code: "AUTH_INVALID_TOKEN",
      };
    }
    const tenantId = typeof body?.tenant_id === "string" ? body.tenant_id : "";
    if (
      !tenantId ||
      !tenantAuthService.accountOwnsTenant(claims.account_id, tenantId)
    ) {
      return {
        error: "Cliente no pertenece a esta cuenta",
        code: "TENANT_NOT_FOUND",
      };
    }
    const client = tenantAuthService
      .clientsOwnedBy(claims.account_id)
      .find((candidate) => candidate.tenant_id === tenantId);
    if (!client) {
      return { error: "Cliente no encontrado", code: "TENANT_NOT_FOUND" };
    }
    const overview = await accountantOverview.getClientOverview(client);
    return overview
      ? { overview }
      : { error: "Cliente no encontrado", code: "TENANT_NOT_FOUND" };
  });

  health.registerData("tenant-profile", async (body?: any) => {
    const tenantId = resolveTenantId(body || {}, tenantAuthService);
    // Leer perfil directamente del env/config sin crear tenant (evita disparar LLM)
    const profile = process.env.TENANT_PROFILE || getDefaultProfile();
    const availableProfiles = tenantManager.getAvailableProfilesList();
    const profileInfo = availableProfiles[profile] || null;

    return {
      tenantId,
      profile,
      profileInfo,
      availableProfiles,
    };
  });

  // ─── Ejecución directa de template (sin LLM) ───────────────────────────
  health.registerData("template/execute", async (body?: any) => {
    const access = resolveTenantAccess(body || {}, tenantAuthService);
    if (!access.ok) return { error: access.error, code: access.code };
    if (!body?.steps || !Array.isArray(body.steps)) {
      return { error: "steps requerido (array de acciones)" };
    }

    const tenantId = access.tenantId;
    const steps: string[] = body.steps;
    const args: Record<string, unknown> = body.args || {};
    const templateName: string = body.templateName || "Template";

    try {
      const tenant = await tenantManager.getTenant(tenantId);
      const results: string[] = [];

      for (const step of steps) {
        if (step.startsWith("mutate:")) {
          const cellType = step.replace("mutate:", "");
          // Sequential on purpose: each mutation must complete before the next step runs.
          // eslint-disable-next-line no-await-in-loop
          await tenant.cortex.executeAction("stimulate_differentiation", {
            type: cellType,
          });
          // No agregar mutaciones al resultado visible
        } else if (step === "__monitor_add") {
          // Step especial: registrar monitor recurrente
          const monitorArgs = args[step] || args;
          const taskId = (monitorArgs as any).taskId || `monitor-${Date.now()}`;
          const url = (monitorArgs as any).url;
          const intervalMinutes = Number((monitorArgs as any).intervalMs) || 5;
          const intervalMs = intervalMinutes * 60000;

          if (!url) {
            results.push("❌ URL requerida para crear monitor");
          } else {
            const monitorProvider = health.dataProviders.get("monitor/add");
            if (monitorProvider) {
              await monitorProvider({
                taskId,
                targets: [url],
                intervalMs,
                tenantId,
              });
              results.push(
                `🔔 Monitor "${taskId}" creado — verificando ${url} cada ${intervalMinutes} min`,
              );
            } else {
              results.push("❌ MonitorRoutes no disponible");
            }
          }
        } else {
          const toolArgs = args[step] || args || {};
          const result = await tenant.cortex.executeAction(step, toolArgs);
          results.push(
            summarizeToolResult(
              step,
              result,
              toolArgs as Record<string, unknown>,
            ),
          );
        }
      }

      return {
        tenantId,
        templateName,
        success: true,
        results,
        stepsExecuted: steps.length,
        usedLLM: false,
      };
    } catch (error: any) {
      return {
        tenantId,
        templateName,
        success: false,
        error: error.message,
        usedLLM: false,
      };
    }
  });
}
