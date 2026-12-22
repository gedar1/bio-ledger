import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  ApiRequestError,
  confirmExpenseSupport,
  downloadExpenseSupport,
  extractExpenseSupport,
  uploadExpenseSupport,
} from "../api";
import { fileToBase64 } from "../shared/fileToBase64";
import type {
  ExpenseSupport,
  ExpenseSupportDraft,
} from "../types/expenseSupport";
import type { Category, Expense } from "../types";
import { MAX_EXPENSE_SUPPORT_BYTES } from "../types/expenseSupport";

interface SupportExpense {
  id: number;
  fecha: string;
  importe_cents: number;
  tasa_btw: 0 | 9 | 21;
  concepto: string;
  categoria_id?: number;
  con_soporte?: boolean;
  expense_support?: ExpenseSupport | null;
}

interface EditableDraft {
  fecha: string;
  amount: string;
  tasa_btw: 0 | 9 | 21 | "";
  concepto: string;
  categoria_id: number | "";
  confidence: number | null;
}

function amountText(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function draftForExpense(
  draft: ExpenseSupportDraft,
  expense: SupportExpense,
): EditableDraft {
  return {
    fecha: draft.fecha ?? expense.fecha,
    amount:
      draft.importe_cents === null
        ? amountText(expense.importe_cents)
        : amountText(draft.importe_cents),
    tasa_btw: draft.tasa_btw ?? expense.tasa_btw,
    concepto: draft.concepto ?? expense.concepto,
    categoria_id: draft.categoria_id ?? expense.categoria_id ?? "",
    confidence: draft.confidence,
  };
}

function base64ToObjectUrl(content: string, mimeType: string): string {
  const binary = atob(content);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

export function ExpenseSupportReview({
  token,
  expense,
  role,
  tenantId,
  categories = [],
  onChanged,
}: Readonly<{
  token: string;
  expense: Expense | SupportExpense;
  role: "client" | "accountant";
  tenantId?: string;
  categories?: readonly Category[];
  onChanged?: () => void;
}>) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [support, setSupport] = useState<ExpenseSupport | null>(
    () => expense.expense_support ?? null,
  );
  const [draft, setDraft] = useState<EditableDraft | null>(() =>
    expense.expense_support?.draft
      ? draftForExpense(expense.expense_support.draft, expense)
      : null,
  );
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  useEffect(() => {
    const persisted = expense.expense_support ?? null;
    setSupport(persisted);
    setDraft(
      persisted?.draft ? draftForExpense(persisted.draft, expense) : null,
    );
    setFile(null);
    setPreviewUrl(null);
  }, [expense.id, expense.expense_support]);

  useEffect(() => {
    if (!support || previewUrl) return;
    let cancelled = false;
    void downloadExpenseSupport(token, role, support.id, tenantId)
      .then((downloaded) => {
        if (!cancelled) {
          setPreviewUrl(
            base64ToObjectUrl(
              downloaded.content_base64,
              downloaded.support.mime_type,
            ),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setError("expenseSupport.downloadFailed");
      });
    return () => {
      cancelled = true;
    };
  }, [previewUrl, role, support, tenantId, token]);

  function chooseFile(next: File | null) {
    setError(null);
    setFile(next);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(next ? URL.createObjectURL(next) : null);
  }

  function validateFile(next: File): string | null {
    if (next.type !== "image/png" && next.type !== "image/jpeg") {
      return "expenseSupport.invalidType";
    }
    if (next.size === 0 || next.size > MAX_EXPENSE_SUPPORT_BYTES) {
      return "expenseSupport.invalidSize";
    }
    return null;
  }

  async function uploadAndExtract(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const uploaded = await uploadExpenseSupport(
        token,
        role,
        {
          expense_id: expense.id,
          filename: file.name,
          mime_type: file.type as "image/png" | "image/jpeg",
          content_base64: await fileToBase64(file),
        },
        tenantId,
      );
      setSupport(uploaded.support);
      setDraft(null);
      try {
        const extracted = await extractExpenseSupport(
          token,
          role,
          uploaded.support.id,
          tenantId,
        );
        setSupport(extracted.support);
        setDraft(draftForExpense(extracted.extraction.draft, expense));
      } catch (extractionError: unknown) {
        if (
          extractionError instanceof ApiRequestError &&
          extractionError.info.code === "provider_image_extraction_unavailable"
        ) {
          setSupport({
            ...uploaded.support,
            status: "EXTRACTION_UNAVAILABLE",
            extraction_error: extractionError.info.code,
          });
          setError("expenseSupport.providerUnavailable");
        } else {
          setError("expenseSupport.extractionFailed");
        }
      }
    } catch {
      setError("expenseSupport.uploadFailed");
    } finally {
      setBusy(false);
    }
  }

  function updateDraft<K extends keyof EditableDraft>(
    key: K,
    value: EditableDraft[K],
  ) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  async function confirmDraft() {
    if (support?.status !== "DRAFT_READY" || !draft || busy) return;
    const amount = Number.parseInt(
      draft.amount.replaceAll(".", "").replace(",", "."),
      10,
    );
    const amountCents = Number.isFinite(amount)
      ? Math.round(
          Number(draft.amount.replaceAll(".", "").replace(",", ".")) * 100,
        )
      : null;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(draft.fecha) ||
      amountCents === null ||
      amountCents <= 0 ||
      draft.tasa_btw === "" ||
      draft.concepto.trim() === "" ||
      draft.categoria_id === ""
    ) {
      setError("expenseSupport.invalidDraft");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const confirmed = await confirmExpenseSupport(
        token,
        role,
        {
          support_id: support.id,
          draft: {
            fecha: draft.fecha,
            importe_cents: amountCents,
            tasa_btw: draft.tasa_btw,
            concepto: draft.concepto.trim(),
            categoria_id: draft.categoria_id,
            confidence: draft.confidence,
          },
        },
        tenantId,
      );
      setSupport(confirmed.support);
      onChanged?.();
    } catch {
      setError("expenseSupport.confirmationFailed");
    } finally {
      setBusy(false);
    }
  }

  const status = support?.status;
  const showDraft = status === "DRAFT_READY" && draft;
  const field =
    "h-9 rounded-lg border border-hairline-strong px-2 text-sm text-ink";

  return (
    <div className="mt-3 rounded-lg border border-hairline-soft bg-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate">
          {t("expenseSupport.title")}
        </p>
        {status && (
          <span className="text-xs text-steel">
            {t(`expenseSupport.status.${status}`)}
          </span>
        )}
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
        >
          {support ? t("expenseSupport.view") : t("expenseSupport.attach")}
        </button>
      </div>
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-support-modal-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-canvas p-5 shadow-xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h3
                id="expense-support-modal-title"
                className="font-serif text-xl"
              >
                {t("expenseSupport.title")}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-sm text-steel hover:text-ink"
              >
                {t("review.cancel")}
              </button>
            </div>
            <form
              onSubmit={(event) => void uploadAndExtract(event)}
              className="mt-2 flex flex-wrap items-center gap-2"
            >
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={(event) =>
                  chooseFile(event.target.files?.[0] ?? null)
                }
                className="max-w-full text-xs text-slate"
              />
              <button
                type="submit"
                disabled={!file || busy}
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-on-primary disabled:opacity-50"
              >
                {busy
                  ? t("expenseSupport.processing")
                  : t("expenseSupport.upload")}
              </button>
            </form>
            <p className="mt-1 text-xs text-steel">
              {t("expenseSupport.pendingNotice")}
            </p>
            {previewUrl && (
              <div className="mt-3">
                <p className="text-xs font-medium text-slate">
                  {t("expenseSupport.original")}
                </p>
                <img
                  src={previewUrl}
                  alt={t("expenseSupport.original")}
                  className="mt-2 max-h-48 max-w-full rounded border border-hairline-soft object-contain"
                />
              </div>
            )}
            {support?.extraction_error && status !== "DRAFT_READY" && (
              <p className="mt-2 text-xs text-primary-deep">
                {support.extraction_error ===
                "provider_image_extraction_unavailable"
                  ? t("expenseSupport.providerUnavailable")
                  : t("expenseSupport.extractionFailed")}
              </p>
            )}
            {showDraft && draft && (
              <div className="mt-3 grid gap-2 rounded-lg border border-hairline-soft p-3 md:grid-cols-2">
                <p className="text-xs font-medium text-slate md:col-span-2">
                  {t("expenseSupport.reviewTitle")}
                </p>
                <label className="flex flex-col gap-1 text-xs text-slate">
                  {t("expenses.date")}
                  <input
                    className={field}
                    type="date"
                    value={draft.fecha}
                    onChange={(event) =>
                      updateDraft("fecha", event.target.value)
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate">
                  {t("expenses.amount")}
                  <input
                    className={field}
                    value={draft.amount}
                    onChange={(event) =>
                      updateDraft("amount", event.target.value)
                    }
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate">
                  {t("expenses.vat")}
                  <select
                    className={field}
                    value={draft.tasa_btw}
                    onChange={(event) =>
                      updateDraft(
                        "tasa_btw",
                        Number(event.target.value) as 0 | 9 | 21,
                      )
                    }
                  >
                    {[0, 9, 21].map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}%
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate">
                  {t("expenses.category")}
                  {categories.length > 0 ? (
                    <select
                      className={field}
                      value={draft.categoria_id}
                      onChange={(event) =>
                        updateDraft(
                          "categoria_id",
                          event.target.value === ""
                            ? ""
                            : Number(event.target.value),
                        )
                      }
                    >
                      <option value="" />
                      {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.nombre}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className={field}
                      type="number"
                      min="1"
                      value={draft.categoria_id}
                      onChange={(event) =>
                        updateDraft(
                          "categoria_id",
                          event.target.value === ""
                            ? ""
                            : Number(event.target.value),
                        )
                      }
                    />
                  )}
                </label>
                <label className="flex flex-col gap-1 text-xs text-slate md:col-span-2">
                  {t("expenses.concept")}
                  <input
                    className={field}
                    value={draft.concepto}
                    onChange={(event) =>
                      updateDraft("concepto", event.target.value)
                    }
                  />
                </label>
                <p className="text-xs text-steel md:col-span-2">
                  {t("expenseSupport.confidence", {
                    value:
                      draft.confidence === null
                        ? "—"
                        : `${Math.round(draft.confidence * 100)}%`,
                  })}
                </p>
                <p className="text-xs text-steel md:col-span-2">
                  {t("expenseSupport.source")}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirmDraft()}
                  className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-on-primary disabled:opacity-50 md:col-span-2"
                >
                  {busy
                    ? t("expenseSupport.confirming")
                    : t("expenseSupport.confirm")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {status === "CONFIRMED" && (
        <p className="mt-2 text-xs text-slate">
          {t("expenseSupport.confirmedPending")}
        </p>
      )}
      {error && <p className="mt-2 text-xs text-primary-deep">{t(error)}</p>}
    </div>
  );
}
