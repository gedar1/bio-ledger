import { describe, expect, it } from "vitest";
import { buildAccountantExpenseAction } from "../../src/atoms/accountantExpenseAction.js";
import {
  extractDateCandidates,
  extractExpenseConcept,
  extractExpenseTextHints,
  extractMoneyCandidates,
  extractVatCandidates,
  hasExpenseRegistrationIntent,
  parseMoneyCandidate,
  resolveDateCandidate,
} from "../../src/atoms/expenseExtraction.js";

describe("expenseExtraction", () => {
  it("detects registration intent without treating a query as a write", () => {
    expect(hasExpenseRegistrationIntent("Quiero registrar un gasto")).toBe(
      true,
    );
    expect(hasExpenseRegistrationIntent("¿Cuáles son mis gastos?")).toBe(false);
  });

  it("finds European and currency-marked money candidates", () => {
    expect(extractMoneyCandidates("Factura: 1.250,75 EUR, IVA 21%")).toEqual([
      "1.250,75 EUR",
    ]);
    expect(extractMoneyCandidates("Total €45,90 y subtotal 40,00")).toEqual([
      "€45,90",
      "40,00",
    ]);
  });

  it("normalizes money candidates to cents", () => {
    expect(parseMoneyCandidate("1.250,75 EUR")).toBe(125075);
    expect(parseMoneyCandidate("$1,315.50")).toBe(131550);
    expect(parseMoneyCandidate("0,00 €")).toBeNull();
  });

  it("extracts and resolves absolute and relative dates", () => {
    expect(
      extractDateCandidates("Fue ayer, 12/03/2026 y luego el 2026-04-01"),
    ).toEqual(["ayer", "12/03/2026", "2026-04-01"]);
    const now = new Date(2026, 2, 20);
    expect(resolveDateCandidate("ayer", now)).toBe("2026-03-19");
    expect(resolveDateCandidate("12/03/2026", now)).toBe("2026-03-12");
    expect(resolveDateCandidate("31/02/2026", now)).toBeNull();
  });

  it("returns only explicit VAT rates", () => {
    expect(extractVatCandidates("gasto con IVA del 21%")).toEqual([21]);
    expect(extractVatCandidates("IVA 21% y luego IVA 9%")).toEqual([21, 9]);
    expect(extractVatCandidates("gasto de combustible")).toEqual([]);
  });

  it("combines deterministic hints for the later Jev selection", () => {
    expect(
      extractExpenseTextHints(
        "Registrar gasto de 125,50 EUR de ayer con IVA 21%",
      ),
    ).toEqual({
      intent: true,
      moneyCandidates: ["125,50 EUR"],
      dateCandidates: ["ayer"],
      vatCandidates: [21],
    });
  });

  it("keeps the user's descriptive phrase as the expense concept", () => {
    expect(
      extractExpenseConcept(
        "Quiero registrar un gasto para Cliente vivo por 25 eur, fue ayer con IVA del 9%, cena con cliente",
        [{ tenant_id: "cliente-vivo", display_name: "Cliente vivo" }],
      ),
    ).toBe("cena con cliente");
  });
  it("builds an authenticated client handoff without trusting a client id", () => {
    const action = buildAccountantExpenseAction(
      "Registrar un gasto para Acme",
      [
        { tenant_id: "acme", display_name: "Acme" },
        { tenant_id: "other", display_name: "Other" },
      ],
      { importe_cents: 12550, confidence: { amount: 0.95 } },
    );
    expect(action).toEqual({
      version: 1,
      kind: "expense_registration",
      status: "form_ready",
      suggested_client: { tenant_id: "acme", display_name: "Acme" },
      extracted: { importe_cents: 12550, confidence: { amount: 0.95 } },
    });
  });

  it("requires client selection when the name is missing or ambiguous", () => {
    const action = buildAccountantExpenseAction(
      "Quiero registrar un gasto",
      [{ tenant_id: "acme", display_name: "Acme" }],
      { confidence: {} },
    );
    expect(action?.status).toBe("client_required");
    expect(action?.suggested_client).toBeUndefined();
  });
});
