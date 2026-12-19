import { describe, expect, it } from "vitest";
import {
  EXPENSE_IMAGE_EXTRACTION_ERROR,
  ExpenseImageExtractionUnavailableError,
  expenseImageExtractionCapability,
  extractExpenseDraft,
} from "../../src/system/expenseImageExtraction.js";

describe("expense image extraction capability gate", () => {
  it("reports the provider blocker without exposing a fake OCR draft", async () => {
    expect(expenseImageExtractionCapability()).toEqual({
      available: false,
      provider: "typesafe",
      model: "jev-latest",
      reason: EXPENSE_IMAGE_EXTRACTION_ERROR,
    });
    await expect(extractExpenseDraft(Buffer.from("image"))).rejects.toBeInstanceOf(
      ExpenseImageExtractionUnavailableError,
    );
    await expect(extractExpenseDraft(Buffer.from("image"))).rejects.toMatchObject({
      code: "provider_image_extraction_unavailable",
      retryable: false,
    });
  });
});
