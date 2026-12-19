import { describe, expect, it } from "vitest";
import {
  decodeExpenseSupportBase64,
  ExpenseSupportValidationError,
  canTransitionExpenseSupport,
  MAX_EXPENSE_SUPPORT_BYTES,
  MAX_EXPENSE_SUPPORT_DIMENSION,
  validateExpenseSupportBytes,
} from "../../src/atoms/expenseSupport.js";

const png = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44,
  0x52, 0, 0, 0, 2, 0, 0, 0, 3,
]);

const jpeg = Buffer.from([
  0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 3, 0, 2, 1, 1, 17, 0xff, 0xd9,
]);

describe("expense support validation", () => {
  it("detects valid PNG and JPEG signatures and dimensions", () => {
    expect(validateExpenseSupportBytes(png).mimeType).toBe("image/png");
    expect(validateExpenseSupportBytes(png).width).toBe(2);
    expect(validateExpenseSupportBytes(jpeg).mimeType).toBe("image/jpeg");
    expect(validateExpenseSupportBytes(jpeg).height).toBe(3);
  });

  it("rejects malformed base64 and unsupported signatures", () => {
    expect(() => decodeExpenseSupportBase64("not base64!")).toThrowError(
      ExpenseSupportValidationError,
    );
    expect(() =>
      validateExpenseSupportBytes(Buffer.from("GIF89a")),
    ).toThrowError("Solo se aceptan imágenes PNG o JPEG válidas");
  });

  it("rejects oversized and out-of-range dimensions", () => {
    expect(() =>
      validateExpenseSupportBytes(Buffer.alloc(MAX_EXPENSE_SUPPORT_BYTES + 1)),
    ).toThrow("La imagen supera el límite permitido");
    const oversizedDimension = Buffer.from(png);
    oversizedDimension.writeUInt32BE(MAX_EXPENSE_SUPPORT_DIMENSION + 1, 16);
    expect(() => validateExpenseSupportBytes(oversizedDimension)).toThrow(
      "Las dimensiones de la imagen no son válidas",
    );
  });

  it("rejects a declared MIME type that disagrees with the bytes", () => {
    expect(() => validateExpenseSupportBytes(png, "image/jpeg")).toThrow(
      "Solo se aceptan imágenes PNG o JPEG válidas",
    );
  });

  it("allows only the explicit draft lifecycle transitions", () => {
    expect(
      canTransitionExpenseSupport("UPLOADED", "EXTRACTION_UNAVAILABLE"),
    ).toBe(true);
    expect(canTransitionExpenseSupport("UPLOADED", "DRAFT_READY")).toBe(true);
    expect(canTransitionExpenseSupport("DRAFT_READY", "CONFIRMED")).toBe(true);
    expect(canTransitionExpenseSupport("UPLOADED", "CONFIRMED")).toBe(false);
    expect(canTransitionExpenseSupport("CONFIRMED", "UPLOADED")).toBe(false);
  });
});
