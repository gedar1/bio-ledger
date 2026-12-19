import { describe, expect, it } from "vitest";
import { findTemporalToolIssue } from "../../src/atoms/temporalToolGuard.js";

const NOW = new Date(2026, 10, 16);

describe("guard de argumentos temporales del LLM", () => {
  it("permite un año explícito en el mensaje", () => {
    expect(findTemporalToolIssue({ year: "2026" }, "balance anual de 2026", NOW)).toBeNull();
  });

  it("bloquea un año inventado cuando el mensaje no tiene año", () => {
    expect(findTemporalToolIssue({ year: "2024" }, "balance de gastos de cliente-vivo", NOW)).toEqual({
      argument: "year",
      message: "¿De qué año quieres la consulta? Indica 2026 si te refieres al año actual u otro año en formato AAAA.",
    });
  });

  it("bloquea un año distinto del solicitado", () => {
    expect(findTemporalToolIssue({ year: "2024" }, "balance anual de 2026", NOW)?.argument).toBe("year");
  });

  it("permite un periodo que aparece en el mensaje", () => {
    expect(findTemporalToolIssue({ periodo: "2026-03" }, "balance de marzo", NOW)).toBeNull();
    expect(findTemporalToolIssue({ periodo: "2025-03" }, "balance de marzo de 2025", NOW)).toBeNull();
  });

  it("bloquea un periodo inventado o ausente", () => {
    expect(findTemporalToolIssue({ periodo: "2024-03" }, "balance de marzo", NOW)?.argument).toBe("periodo");
    expect(findTemporalToolIssue({ periodo: "2026-03" }, "balance de cliente-vivo", NOW)?.argument).toBe("periodo");
  });

  it("ignora un periodo opcional que la herramienta no recibió", () => {
    expect(findTemporalToolIssue({}, "lista los gastos de cliente-vivo", NOW)).toBeNull();
  });
});
