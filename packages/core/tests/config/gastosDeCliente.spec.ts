import { describe, it, expect } from "vitest";
import { ledgerAccountantProfile } from "../../src/config/ledgerProfiles.js";
import { LEDGER_ACCOUNTANT_CELL } from "../../src/config/ledgerCellTypes.js";

describe("cadena gastos-de-cliente", () => {
  const chain = ledgerAccountantProfile.chains?.find(
    (c) => c.id === "gastos-de-cliente",
  );

  it("pide el cliente y deja el periodo y el estado como opcionales", () => {
    expect(
      chain?.requires.map((r) => [r.name, r.extractor, !!r.optional]),
    ).toEqual([
      ["cliente", "cliente", false],
      ["periodo", "periodo", true],
      ["estado", "estado", true],
    ]);
  });

  it("llama a list_client_expenses con los tres datos, sin modelo", () => {
    expect(chain?.steps).toEqual([
      {
        cell: LEDGER_ACCOUNTANT_CELL,
        tool: "list_client_expenses",
        args: {
          tenantId: "$requires.cliente",
          periodo: "$requires.periodo",
          estado: "$requires.estado",
        },
      },
    ]);
    expect(chain?.respond).toBe("tool");
    expect(chain?.view).toBe("table");
  });
});

describe("cadenas de cálculos del contador", () => {
  const cases = [
    {
      id: "estado-de-cuenta-de-cliente",
      tool: "get_client_statement",
      extractor: "periodo",
      argument: "periodo",
      view: "card",
    },
    {
      id: "estado-de-cuenta-anual-de-cliente",
      tool: "get_client_annual_statement",
      extractor: "anio",
      argument: "year",
      view: "card",
    },
    {
      id: "gasto-mensual-anual-de-cliente",
      tool: "get_client_monthly_totals",
      extractor: "anio",
      argument: "year",
      view: "table",
    },
    {
      id: "gasto-por-categoria-de-cliente",
      tool: "get_client_category_totals",
      extractor: "periodo",
      argument: "periodo",
      view: "table",
    },
    {
      id: "gasto-mas-caro-de-cliente",
      tool: "get_client_largest_expense",
      extractor: "periodo",
      argument: "periodo",
      view: undefined,
    },
  ] as const;

  it.each(cases)(
    "declara $tool con cliente y $extractor",
    ({ id, tool, extractor, argument, view }) => {
      const chain = ledgerAccountantProfile.chains?.find(
        (item) => item.id === id,
      );
      expect(
        chain?.requires.map((requirement) => requirement.extractor),
      ).toEqual(["cliente", extractor]);
      expect(chain?.steps).toEqual([
        {
          cell: LEDGER_ACCOUNTANT_CELL,
          tool,
          args: {
            tenantId: "$requires.cliente",
            [argument]: `$requires.${extractor}`,
          },
        },
      ]);
      expect(chain?.respond).toBe("tool");
      expect(chain?.view).toBe(view);
    },
  );
});
