import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExpenseMolecule } from "../../../src/molecules/ExpenseMolecule.js";
import { ledgerRegistrations } from "../../../src/cells/ledgerCells.js";
import { LEDGER_ACCOUNTANT_CELL } from "../../../src/config/ledgerCellTypes.js";

type Handler = (
  args: Record<string, unknown>,
) => Promise<{ content: { text: string }[] }>;

function fakeServer() {
  const handlers: Record<string, Handler> = {};
  return {
    handlers,
    server: {
      registerTool: (name: string, _config: unknown, handler: Handler) => {
        handlers[name] = handler;
      },
    },
  };
}

describe("herramientas del contador por tenantId", () => {
  let dir: string;
  let sessionDb: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "ledger-contador-"));
    sessionDb = join(dir, "contador-1.db");
    // Base del cliente "cliente-235" con un gasto pendiente.
    const client = new ExpenseMolecule(join(dir, "cliente-235.db"));
    await client.initialize();
    const categoryId = client.listCategories()[0].id;
    client.createExpense(
      {
        fecha: "2025-03-10",
        importe_cents: 4500,
        tasa_btw: 21,
        concepto: "Taxi",
        categoria_id: categoryId,
        con_soporte: true,
      },
      "CLIENT",
    );
    await client.dispose();
  });

  afterEach(() => {
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  });

  function registerAccountantTools() {
    const registration = ledgerRegistrations.find(
      (r) => r.type === LEDGER_ACCOUNTANT_CELL,
    )!;
    const { handlers, server } = fakeServer();
    registration.registerTools(
      server as never,
      {
        tenantDbPath: sessionDb,
        getResource: () => undefined,
        trackResource: () => undefined,
      } as never,
    );
    return handlers;
  }

  it("lista los pendientes del cliente indicado, leyendo su propia base", async () => {
    const handlers = registerAccountantTools();
    const res = await handlers["list_pending_expenses"]({
      tenantId: "cliente-235",
    });
    expect(res.content[0].text).toContain("Taxi");
  });

  it("los pendientes se devuelven también como tabla", async () => {
    const handlers = registerAccountantTools();
    const res = (await handlers["list_pending_expenses"]({
      tenantId: "cliente-235",
    })) as {
      structuredContent?: {
        view?: { type: string; titleKey: string; rows: unknown[][] };
      };
    };
    expect(res.structuredContent?.view?.type).toBe("table");
    expect(res.structuredContent?.view?.titleKey).toBe("chat.viewPendingTitle");
    expect(res.structuredContent?.view?.rows).toHaveLength(1);
  });

  it("un cliente sin gastos responde que no hay pendientes, sin tocar otra base", async () => {
    const handlers = registerAccountantTools();
    const res = await handlers["list_pending_expenses"]({
      tenantId: "cliente-nuevo",
    });
    expect(res.content[0].text).toBe("No hay gastos pendientes.");
  });

  it("rechaza un tenantId con caracteres de ruta", async () => {
    const handlers = registerAccountantTools();
    await expect(
      handlers["list_pending_expenses"]({ tenantId: "../otra" }),
    ).rejects.toThrow();
  });

  it("el estado de cuenta devuelve también su tarjeta estructurada", async () => {
    const handlers = registerAccountantTools();
    const res = (await handlers["get_client_statement"]({
      tenantId: "cliente-235",
      periodo: "2025-03",
    })) as {
      structuredContent?: { view?: { type: string; items: unknown[] } };
    };
    expect(res.structuredContent?.view?.type).toBe("card");
    expect(res.structuredContent?.view?.items).toHaveLength(4);
  });

  it("calcula el estado anual del cliente", async () => {
    const handlers = registerAccountantTools();
    const res = await handlers["get_client_annual_statement"]({
      tenantId: "cliente-235",
      year: "2025",
    });
    expect(res.content[0].text).toContain("Estado de cuenta 2025");
  });

  it("devuelve los totales mensuales del año pedido", async () => {
    const handlers = registerAccountantTools();
    const res = (await handlers["get_client_monthly_totals"]({
      tenantId: "cliente-235",
      year: "2025",
    })) as {
      content: { text: string }[];
      structuredContent?: { view?: { type: string; rows: unknown[][] } };
    };
    expect(res.content[0].text).toContain("2025-03");
    expect(res.structuredContent?.view?.type).toBe("table");
    expect(res.structuredContent?.view?.rows).toHaveLength(12);
  });

  it("devuelve el gasto por categoría del periodo", async () => {
    const handlers = registerAccountantTools();
    const res = await handlers["get_client_category_totals"]({
      tenantId: "cliente-235",
      periodo: "2025-03",
    });
    expect(res.content[0].text).toContain("por categoría");
    expect(res.content[0].text).toContain("45,00");
  });

  it("devuelve el gasto más caro del periodo", async () => {
    const handlers = registerAccountantTools();
    const res = await handlers["get_client_largest_expense"]({
      tenantId: "cliente-235",
      periodo: "2025-03",
    });
    expect(res.content[0].text).toContain("Gasto más caro de 2025-03");
    expect(res.content[0].text).toContain("Taxi");
  });
});

describe("listado de gastos del cliente por tenantId", () => {
  let dir: string;
  let sessionDb: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "ledger-listado-"));
    sessionDb = join(dir, "contador-1.db");
    const client = new ExpenseMolecule(join(dir, "cliente-235.db"));
    await client.initialize();
    const categoryId = client.listCategories()[0].id;
    client.createExpense(
      {
        fecha: "2025-03-10",
        importe_cents: 4500,
        tasa_btw: 21,
        concepto: "Taxi",
        categoria_id: categoryId,
        con_soporte: true,
      },
      "CLIENT",
    );
    await client.dispose();
  });

  afterEach(() => {
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  });

  function handlerFor(name: string) {
    const registration = ledgerRegistrations.find(
      (r) => r.type === LEDGER_ACCOUNTANT_CELL,
    )!;
    const { handlers, server } = fakeServer();
    registration.registerTools(
      server as never,
      {
        tenantDbPath: sessionDb,
        getResource: () => undefined,
        trackResource: () => undefined,
      } as never,
    );
    return handlers[name];
  }

  it("sin filtros devuelve todos los gastos del cliente", async () => {
    const res = await handlerFor("list_client_expenses")({
      tenantId: "cliente-235",
    });
    expect(res.content[0].text).toContain("Taxi");
  });

  it("filtra por periodo", async () => {
    const handler = handlerFor("list_client_expenses");
    expect(
      (await handler({ tenantId: "cliente-235", periodo: "2025-03" }))
        .content[0].text,
    ).toContain("Taxi");
    expect(
      (await handler({ tenantId: "cliente-235", periodo: "2025-02" }))
        .content[0].text,
    ).toBe("No hay gastos.");
  });

  it("filtra por estado", async () => {
    const handler = handlerFor("list_client_expenses");
    expect(
      (await handler({ tenantId: "cliente-235", estado: "PENDIENTE" }))
        .content[0].text,
    ).toContain("Taxi");
    expect(
      (await handler({ tenantId: "cliente-235", estado: "APROBADO" }))
        .content[0].text,
    ).toBe("No hay gastos.");
  });

  it("un periodo no válido responde con el aviso de periodo", async () => {
    const res = await handlerFor("list_client_expenses")({
      tenantId: "cliente-235",
      periodo: "marzo",
    });
    expect(res.content[0].text).toContain("Periodo no válido");
  });
});

describe.skip("pendientes de todos los clientes", () => {
  let dir: string;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "ledger-todos-"));
    for (const [id, concepto] of [
      ["cliente-235", "Taxi"],
      ["cliente-240", "Papel"],
    ] as const) {
      const client = new ExpenseMolecule(join(dir, `${id}.db`));
      await client.initialize();
      const categoryId = client.listCategories()[0].id;
      client.createExpense(
        {
          fecha: "2025-03-10",
          importe_cents: 4500,
          tasa_btw: 21,
          concepto,
          categoria_id: categoryId,
          con_soporte: true,
        },
        "CLIENT",
      );
      await client.dispose();
    }
  });

  afterEach(() => {
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  });

  function handler() {
    const registration = ledgerRegistrations.find(
      (r) => r.type === LEDGER_ACCOUNTANT_CELL,
    )!;
    const { handlers, server } = fakeServer();
    registration.registerTools(
      server as never,
      {
        tenantDbPath: join(dir, "contador-1.db"),
        getResource: () => undefined,
        trackResource: () => undefined,
      } as never,
    );
    return handlers["list_pending_all_clients"];
  }

  it("reúne los pendientes de cada cliente con su nombre en la vista", async () => {
    const clientes = [
      { tenant_id: "cliente-235", display_name: "Juan Pérez" },
      { tenant_id: "cliente-240", display_name: "Ana López" },
    ];
    const res = (await handler()({ clientes })) as {
      content: { text: string }[];
      structuredContent?: {
        view?: { type: string; rows: unknown[][]; total?: number };
      };
    };
    expect(res.content[0].text).toBe(
      "2 gasto(s) pendiente(s) en 2 cliente(s).",
    );
    expect(res.structuredContent?.view?.type).toBe("table");
    expect(res.structuredContent?.view?.rows.map((r) => r[0])).toEqual([
      "Juan Pérez",
      "Ana López",
    ]);
    expect(res.structuredContent?.view?.total).toBe(9000);
  });

  it("sin clientes en la cuenta responde que no hay clientes", async () => {
    const res = await handler()({ clientes: [] });
    expect(res.content[0].text).toBe("No hay clientes en la cuenta.");
  });
});
