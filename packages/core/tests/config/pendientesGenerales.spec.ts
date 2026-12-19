import { describe, it, expect } from "vitest";
import { ledgerAccountantProfile } from "../../src/config/ledgerProfiles.js";
import { LEDGER_ACCOUNTANT_CELL } from "../../src/config/ledgerCellTypes.js";

describe.skip("cadena pendientes-generales", () => {
  const chain = ledgerAccountantProfile.chains?.find((c) => c.id === "pendientes-generales");

  it("no pide ningún dato: la lista de clientes la pone el servidor", () => {
    expect(chain?.requires).toEqual([]);
  });

  it("llama a list_pending_all_clients y responde con tabla", () => {
    expect(chain?.steps).toEqual([{ cell: LEDGER_ACCOUNTANT_CELL, tool: "list_pending_all_clients", args: {} }]);
    expect(chain?.respond).toBe("tool");
    expect(chain?.view).toBe("table");
  });
});
