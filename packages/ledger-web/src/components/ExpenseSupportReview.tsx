import { useTranslation } from "react-i18next";
import { useExpenseSupport } from "../hooks/useExpenseSupport";
import type { SupportExpense } from "../hooks/useExpenseSupport";
import type { Category, Expense } from "../types";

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
  const {
    file,
    previewUrl,
    support,
    draft,
    busy,
    modalOpen,
    setModalOpen,
    error,
    chooseFile,
    updateDraft,
    uploadAndExtract,
    confirmDraft,
  } = useExpenseSupport({ token, expense, role, tenantId, onChanged });

  const status = support?.status;
  const showDraft = status === "DRAFT_READY" && draft;
  const field =
    "h-9 rounded-lg border border-hairline-strong px-2 text-sm text-ink";

  return (
    <div id="expense-support-review" className="mt-3  bg-canvas p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
