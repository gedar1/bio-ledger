import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  ExpenseMolecule,
  ExpenseRuleError,
} from "../../src/molecules/ExpenseMolecule.js";
import { validateExpenseSupportBytes } from "../../src/atoms/expenseSupport.js";

const png = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52, 0, 0, 0, 2, 0, 0, 0, 3,
]);

describe("ExpenseMolecule expense support", () => {
  let dir: string;
  let store: ExpenseMolecule;
  let expenseId: number;

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "expense-support-"));
    store = new ExpenseMolecule(join(dir, "tenant.db"));
    await store.initialize();
    expenseId = store.createExpense(
      {
        fecha: "2025-03-10",
        importe_cents: 1250,
        tasa_btw: 21,
        concepto: "Papel A4",
        categoria_id: store.listCategories()[0].id,
      },
      "CLIENT",
    ).id;
  });

  afterEach(async () => {
    await store.dispose();
    rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  });

  it("round-trips immutable BLOB bytes and metadata", () => {
    const support = store.createExpenseSupport(
      expenseId,
      validateExpenseSupportBytes(png),
      "CLIENT",
      "ticket.png",
    );
    const original = store.getExpenseSupportOriginal(support.id);
    expect(original?.bytes).toEqual(png);
    expect(original?.support.sha256).toBe(support.sha256);
    expect(original?.support.status).toBe("UPLOADED");
    expect(store.getExpense(expenseId)?.con_soporte).toBe(true);
  });

  it("keeps extraction unavailable and approval blocked until confirmation", () => {
    const support = store.createExpenseSupport(
      expenseId,
      validateExpenseSupportBytes(png),
      "CLIENT",
    );
    store.markExpenseSupportExtractionUnavailable(
      support.id,
      "provider_image_extraction_unavailable",
    );
    expect(store.getExpense(expenseId)?.estado).toBe("PENDIENTE");
    expect(() =>
      store.decideExpense(expenseId, "APROBADO", "contador"),
    ).toThrow("soporte pendiente de confirmación");
  });

  it("confirms a typed draft and writes only still-pending fields", () => {
    const support = store.createExpenseSupport(
      expenseId,
      validateExpenseSupportBytes(png),
      "CLIENT",
    );
    store.saveExpenseSupportDraft(support.id, {
      fecha: "2025-03-11",
      importe_cents: 1500,
      tasa_btw: null,
      concepto: "Papel confirmado",
      categoria_id: null,
      confidence: 0.8,
    });
    const result = store.confirmExpenseSupport(support.id, "contador");
    expect(result.support.status).toBe("CONFIRMED");
    expect(result.expense.fecha).toBe("2025-03-11");
    expect(result.expense.importe_cents).toBe(1500);
    expect(result.expense.tasa_btw).toBe(21);
    expect(result.expense.estado).toBe("PENDIENTE");
    expect(() => store.confirmExpenseSupport(support.id, "contador")).toThrow(
      ExpenseRuleError,
    );
    expect(store.decideExpense(expenseId, "APROBADO", "contador").estado).toBe(
      "APROBADO",
    );
  });
});
