import { createHash } from "node:crypto";
import { z } from "zod";
import { BTW_RATES } from "./expenseRules.js";

export const MAX_EXPENSE_SUPPORT_BYTES = 8 * 1024 * 1024;
export const MAX_EXPENSE_SUPPORT_PIXELS = 40_000_000;
export const MAX_EXPENSE_SUPPORT_DIMENSION = 10_000;

export const ExpenseSupportStatusSchema = z.enum([
  "UPLOADED",
  "EXTRACTION_UNAVAILABLE",
  "DRAFT_READY",
  "CONFIRMED",
]);
export type ExpenseSupportStatus = z.infer<typeof ExpenseSupportStatusSchema>;

export const ExpenseSupportDraftSchema = z.object({
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  importe_cents: z.number().int().positive().nullable(),
  tasa_btw: z
    .union([
      z.literal(BTW_RATES[0]),
      z.literal(BTW_RATES[1]),
      z.literal(BTW_RATES[2]),
    ])
    .nullable(),
  concepto: z.string().trim().min(1).max(200).nullable(),
  categoria_id: z.number().int().positive().nullable(),
  confidence: z.number().min(0).max(1).nullable(),
});
export type ExpenseSupportDraft = z.infer<typeof ExpenseSupportDraftSchema>;

export const ExpenseSupportUploadSchema = z.object({
  expense_id: z.number().int().positive(),
  filename: z.string().trim().min(1).max(255).optional(),
  mime_type: z.enum(["image/png", "image/jpeg"]).optional(),
  content_base64: z
    .string()
    .min(1)
    .max(Math.ceil((MAX_EXPENSE_SUPPORT_BYTES * 4) / 3) + 128),
});
export type ExpenseSupportUpload = z.infer<typeof ExpenseSupportUploadSchema>;

export const ExpenseSupportConfirmedDraftSchema =
  ExpenseSupportDraftSchema.extend({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    importe_cents: z.number().int().positive(),
    tasa_btw: z.union([
      z.literal(BTW_RATES[0]),
      z.literal(BTW_RATES[1]),
      z.literal(BTW_RATES[2]),
    ]),
    concepto: z.string().trim().min(1).max(200),
    categoria_id: z.number().int().positive(),
  });
export type ExpenseSupportConfirmedDraft = z.infer<
  typeof ExpenseSupportConfirmedDraftSchema
>;

export const ExpenseSupportConfirmationSchema = z.object({
  support_id: z.number().int().positive(),
  draft: ExpenseSupportConfirmedDraftSchema,
});

export interface ValidatedExpenseSupport {
  bytes: Buffer;
  mimeType: "image/png" | "image/jpeg";
  byteSize: number;
  width: number;
  height: number;
  sha256: string;
}

export function validateExpenseSupportBytes(
  bytes: Uint8Array,
  declaredMimeType?: string,
): ValidatedExpenseSupport {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_EXPENSE_SUPPORT_BYTES) {
    throw new ExpenseSupportValidationError(
      "IMAGE_SIZE_INVALID",
      "La imagen supera el límite permitido",
    );
  }

  const mimeType = detectImageMimeType(bytes);
  if (!mimeType || (declaredMimeType && declaredMimeType !== mimeType)) {
    throw new ExpenseSupportValidationError(
      "IMAGE_FORMAT_INVALID",
      "Solo se aceptan imágenes PNG o JPEG válidas",
    );
  }

  const dimensions =
    mimeType === "image/png"
      ? readPngDimensions(bytes)
      : readJpegDimensions(bytes);
  if (
    dimensions.width < 1 ||
    dimensions.height < 1 ||
    dimensions.width > MAX_EXPENSE_SUPPORT_DIMENSION ||
    dimensions.height > MAX_EXPENSE_SUPPORT_DIMENSION ||
    dimensions.width * dimensions.height > MAX_EXPENSE_SUPPORT_PIXELS
  ) {
    throw new ExpenseSupportValidationError(
      "IMAGE_DIMENSIONS_INVALID",
      "Las dimensiones de la imagen no son válidas",
    );
  }

  return {
    bytes: Buffer.from(bytes),
    mimeType,
    byteSize: bytes.byteLength,
    width: dimensions.width,
    height: dimensions.height,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

export function decodeExpenseSupportBase64(value: string): Buffer {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value) || value.length % 4 === 1) {
    throw new ExpenseSupportValidationError(
      "BASE64_INVALID",
      "El contenido de la imagen no es base64 válido",
    );
  }
  const bytes = Buffer.from(value, "base64");
  if (
    bytes.length === 0 ||
    bytes.toString("base64") !== value.replace(/\s/g, "")
  ) {
    throw new ExpenseSupportValidationError(
      "BASE64_INVALID",
      "El contenido de la imagen no es base64 válido",
    );
  }
  return bytes;
}

export function validateExpenseSupportDraft(
  draft: unknown,
): ExpenseSupportDraft {
  return ExpenseSupportDraftSchema.parse(draft);
}

export function canTransitionExpenseSupport(
  from: ExpenseSupportStatus,
  to: ExpenseSupportStatus,
): boolean {
  return (
    (from === "UPLOADED" && to === "EXTRACTION_UNAVAILABLE") ||
    (from === "UPLOADED" && to === "DRAFT_READY") ||
    (from === "DRAFT_READY" && to === "CONFIRMED")
  );
}

export class ExpenseSupportValidationError extends Error {
  constructor(
    readonly code:
      | "IMAGE_SIZE_INVALID"
      | "IMAGE_FORMAT_INVALID"
      | "IMAGE_DIMENSIONS_INVALID"
      | "BASE64_INVALID",
    message: string,
  ) {
    super(message);
    this.name = "ExpenseSupportValidationError";
  }
}

function detectImageMimeType(
  bytes: Uint8Array,
): "image/png" | "image/jpeg" | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "image/jpeg";
  return null;
}

function readPngDimensions(bytes: Uint8Array): {
  width: number;
  height: number;
} {
  if (
    bytes.length < 24 ||
    bytes[12] !== 0x49 ||
    bytes[13] !== 0x48 ||
    bytes[14] !== 0x44 ||
    bytes[15] !== 0x52
  ) {
    throw new ExpenseSupportValidationError(
      "IMAGE_FORMAT_INVALID",
      "El PNG no tiene una cabecera válida",
    );
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function readJpegDimensions(bytes: Uint8Array): {
  width: number;
  height: number;
} {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) break;
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: (bytes[offset + 5] << 8) | bytes[offset + 6],
        width: (bytes[offset + 7] << 8) | bytes[offset + 8],
      };
    }
    offset += 2 + length;
  }
  throw new ExpenseSupportValidationError(
    "IMAGE_FORMAT_INVALID",
    "El JPEG no tiene dimensiones legibles",
  );
}
