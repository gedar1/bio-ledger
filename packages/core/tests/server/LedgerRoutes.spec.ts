import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import Database from "better-sqlite3";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initializePlatformSchema } from "../../src/server/services/platformSchema.js";
import { AccountantAuthService } from "../../src/server/services/AccountantAuthService.js";
import { TenantRegistryService } from "../../src/server/services/TenantRegistryService.js";
import { TenantAuthService } from "../../src/server/services/TenantAuthService.js";
import { setupLedgerRoutes } from "../../src/server/routes/LedgerRoutes.js";
import { buildTokenVerifier } from "../../src/server/middleware/requestAccess.js";
import { MAX_EXPENSE_SUPPORT_BYTES } from "../../src/atoms/expenseSupport.js";

type Handler = (
  params?: unknown,
) => Promise<{ _statusCode: number; body: any }>;

describe("rutas de gastos", () => {
  let dir: string;
  let db: InstanceType<typeof Database>;
  let tenantAuth: TenantAuthService;
  let handlers: Record<string, Handler>;
  let accountantToken: string;
  let otherAccountantToken: string;
  let clientToken: string;
  let ledger: { dispose(): Promise<void> };

  beforeEach(async () => {
    vi.stubEnv("PLATFORM_SECRET", "test-platform-secret");
    dir = mkdtempSync(join(tmpdir(), "ledger-routes-"));
    db = new Database(":memory:");
    initializePlatformSchema(db);

    const accountants = new AccountantAuthService(db);
    const account = await accountants.createAccountant({
      username: "contador",
      password: "clave-de-prueba-larga",
    });
    db.prepare(
      "INSERT INTO platform_accounts (username, password_hash) VALUES ('otro', 'x:y')",
    ).run();
    accountantToken = accountants.issueToken(account);
    otherAccountantToken = accountants.issueToken({ id: 2, username: "otro" });

    const tenantsDir = join(dir, "tenants");
    const registry = new TenantRegistryService(tenantsDir);
    registry.initialize(db);
    tenantAuth = new TenantAuthService(registry);
    registry.create({
      tenant_id: "cliente-a",
      display_name: "A",
      profile: "domain",
      owner_id: String(account.id),
    });
    registry.create({
      tenant_id: "cliente-b",
      display_name: "B",
      profile: "domain",
      owner_id: "999",
    });
    clientToken = tenantAuth.issueTenantToken(
      "cliente-a",
      "domain",
      "operator",
    ).token;

    handlers = {};
    ledger = setupLedgerRoutes(
      {
        registerData: (name: string, fn: Handler) => {
          handlers[name] = fn;
        },
      } as never,
      tenantAuth,
      dir,
    );
  });

  afterEach(async () => {
    await ledger.dispose();
    db.close();
    // Windows puede tardar en soltar el archivo tras cerrar la base.
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
    vi.unstubAllEnvs();
  });

  const gasto = {
    fecha: "2025-02-14",
    importe_cents: 2400,
    tasa_btw: 21,
    concepto: "Cartuchos",
  };

  it("el cliente crea y lista solo sus gastos, creados por él", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;

    const created = await handlers["ledger/expenses/create"]({
      _authHeader: `Bearer ${clientToken}`,
      ...gasto,
      categoria_id: categoryId,
    });
    expect(created._statusCode).toBe(201);
    expect(created.body.data.expense.creado_por).toBe("CLIENT");

    const list = await handlers["ledger/expenses/list"]({
      _authHeader: `Bearer ${clientToken}`,
    });
    expect(list.body.data.expenses).toHaveLength(1);
  });

  it("el contador registra y aprueba gastos de su cliente", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;
    const created = await handlers["ledger/accountant/expenses/create"]({
      _authHeader: `Bearer ${accountantToken}`,
      tenant_id: "cliente-a",
      ...gasto,
      categoria_id: categoryId,
      con_soporte: true,
    });
    expect(created.body.data.expense.creado_por).toBe("ACCOUNTANT");

    const decided = await handlers["ledger/accountant/expenses/decide"]({
      _authHeader: `Bearer ${accountantToken}`,
      tenant_id: "cliente-a",
      id: created.body.data.expense.id,
      decision: "APROBADO",
    });
    expect(decided._statusCode).toBe(200);
    expect(decided.body.data.expense.estado).toBe("APROBADO");
  });

  it("el contador no ve ni decide gastos de un cliente ajeno", async () => {
    const res = await handlers["ledger/accountant/expenses/list"]({
      _authHeader: `Bearer ${accountantToken}`,
      tenant_id: "cliente-b",
    });
    expect(res._statusCode).toBe(404);

    const otro = await handlers["ledger/accountant/expenses/list"]({
      _authHeader: `Bearer ${otherAccountantToken}`,
      tenant_id: "cliente-a",
    });
    expect(otro._statusCode).toBe(404);
  });

  it("el rechazo sin nota responde 422", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;
    const created = await handlers["ledger/expenses/create"]({
      _authHeader: `Bearer ${clientToken}`,
      ...gasto,
      categoria_id: categoryId,
    });

    const res = await handlers["ledger/accountant/expenses/decide"]({
      _authHeader: `Bearer ${accountantToken}`,
      tenant_id: "cliente-a",
      id: created.body.data.expense.id,
      decision: "RECHAZADO",
    });
    expect(res._statusCode).toBe(422);
  });

  it("sube soporte, conserva el BLOB y devuelve el bloqueo de extracción", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;
    const created = await handlers["ledger/expenses/create"]({
      _authHeader: `Bearer ${clientToken}`,
      ...gasto,
      categoria_id: categoryId,
    });
    const content = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
      0x44, 0x52, 0, 0, 0, 2, 0, 0, 0, 3,
    ]);
    const uploaded = await handlers["ledger/expenses/support/upload"]({
      _authHeader: `Bearer ${clientToken}`,
      expense_id: created.body.data.expense.id,
      filename: "ticket.png",
      content_base64: content.toString("base64"),
    });
    expect(uploaded._statusCode).toBe(201);
    expect(uploaded.body.data.support.status).toBe("UPLOADED");

    const download = await handlers["ledger/expenses/support/download"]({
      _authHeader: `Bearer ${clientToken}`,
      support_id: uploaded.body.data.support.id,
    });
    expect(Buffer.from(download.body.data.content_base64, "base64")).toEqual(
      content,
    );

    const extracted = await handlers["ledger/expenses/support/extract"]({
      _authHeader: `Bearer ${clientToken}`,
      support_id: uploaded.body.data.support.id,
    });
    expect(extracted._statusCode).toBe(503);
    expect(extracted.body.error.code).toBe(
      "provider_image_extraction_unavailable",
    );
    const pending = await handlers["ledger/expenses/list"]({
      _authHeader: `Bearer ${clientToken}`,
    });
    expect(pending.body.data.expenses[0].estado).toBe("PENDIENTE");
    expect(pending.body.data.expenses[0].expense_support.status).toBe(
      "EXTRACTION_UNAVAILABLE",
    );
  });

  it("rechaza formatos malformados y cargas que superan el límite", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;
    const created = await handlers["ledger/expenses/create"]({
      _authHeader: `Bearer ${clientToken}`,
      ...gasto,
      categoria_id: categoryId,
    });
    const malformed = await handlers["ledger/expenses/support/upload"]({
      _authHeader: `Bearer ${clientToken}`,
      expense_id: created.body.data.expense.id,
      content_base64: Buffer.from("not-an-image").toString("base64"),
    });
    expect(malformed._statusCode).toBe(422);
    expect(malformed.body.error.code).toBe("IMAGE_FORMAT_INVALID");

    const oversized = await handlers["ledger/expenses/support/upload"]({
      _authHeader: `Bearer ${clientToken}`,
      expense_id: created.body.data.expense.id,
      content_base64: Buffer.alloc(MAX_EXPENSE_SUPPORT_BYTES + 1).toString(
        "base64",
      ),
    });
    expect(oversized._statusCode).toBe(422);
    expect(oversized.body.error.code).toBe("IMAGE_SIZE_INVALID");
  });

  it("no permite descargar el soporte desde otro tenant", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;
    const created = await handlers["ledger/expenses/create"]({
      _authHeader: `Bearer ${clientToken}`,
      ...gasto,
      categoria_id: categoryId,
    });
    const content = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
      0x44, 0x52, 0, 0, 0, 2, 0, 0, 0, 3,
    ]);
    const uploaded = await handlers["ledger/expenses/support/upload"]({
      _authHeader: `Bearer ${clientToken}`,
      expense_id: created.body.data.expense.id,
      content_base64: content.toString("base64"),
    });
    const otherClientToken = tenantAuth.issueTenantToken(
      "cliente-b",
      "domain",
      "operator",
    ).token;
    const denied = await handlers["ledger/expenses/support/download"]({
      _authHeader: `Bearer ${otherClientToken}`,
      support_id: uploaded.body.data.support.id,
    });
    expect(denied._statusCode).toBe(404);
  });

  it("exige los campos revisados antes de confirmar el soporte", async () => {
    const categoryId = (
      await handlers["ledger/categories/list"]({
        _authHeader: `Bearer ${clientToken}`,
      })
    ).body.data.categories[0].id;
    const created = await handlers["ledger/expenses/create"]({
      _authHeader: `Bearer ${clientToken}`,
      ...gasto,
      categoria_id: categoryId,
    });
    const content = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
      0x44, 0x52, 0, 0, 0, 2, 0, 0, 0, 3,
    ]);
    const uploaded = await handlers["ledger/expenses/support/upload"]({
      _authHeader: `Bearer ${clientToken}`,
      expense_id: created.body.data.expense.id,
      content_base64: content.toString("base64"),
    });
    const confirmed = await handlers["ledger/expenses/support/confirm"]({
      _authHeader: `Bearer ${clientToken}`,
      support_id: uploaded.body.data.support.id,
    });
    expect(confirmed._statusCode).toBe(422);
    expect(confirmed.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("bloquea soporte de un tenant ajeno y registra la compuerta", async () => {
    const denied = await handlers["ledger/accountant/expenses/support/upload"]({
      _authHeader: `Bearer ${accountantToken}`,
      tenant_id: "cliente-b",
      expense_id: 1,
      content_base64: "aGVsbG8=",
    });
    expect(denied._statusCode).toBe(404);
    const verify = buildTokenVerifier(() => tenantAuth);
    expect(
      verify(
        `Bearer ${accountantToken}`,
        "/api/ledger/accountant/expenses/support/upload",
      ),
    ).toBe("allow");
    expect(
      verify(
        `Bearer ${clientToken}`,
        "/api/ledger/accountant/expenses/support/upload",
      ),
    ).toBe("forbidden");
    expect(
      verify(`Bearer ${clientToken}`, "/api/ledger/expenses/support/upload"),
    ).toBe("allow");
  });
});
