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
import { MAX_EXPENSE_SUPPORT_BYTES } from "../types/expenseSupport";

export interface SupportExpense {
  id: number;
  fecha: string;
  importe_cents: number;
  tasa_btw: 0 | 9 | 21;
  concepto: string;
  categoria_id?: number;
  con_soporte?: boolean;
  expense_support?: ExpenseSupport | null;
}

export interface EditableSupportDraft {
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
): EditableSupportDraft {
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

export function useExpenseSupport({
  token,
  expense,
  role,
  tenantId,
  onChanged,
}: Readonly<{
  token: string;
  expense: SupportExpense;
  role: "client" | "accountant";
  tenantId?: string;
  onChanged?: () => void;
}>) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [support, setSupport] = useState<ExpenseSupport | null>(
    () => expense.expense_support ?? null,
  );
  const [draft, setDraft] = useState<EditableSupportDraft | null>(() =>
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
        if (!cancelled)
          setPreviewUrl(
            base64ToObjectUrl(
              downloaded.content_base64,
              downloaded.support.mime_type,
            ),
          );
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
  function updateDraft<K extends keyof EditableSupportDraft>(
    key: K,
    value: EditableSupportDraft[K],
  ) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }
  async function uploadAndExtract(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size === 0 ||
      file.size > MAX_EXPENSE_SUPPORT_BYTES
    ) {
      setError(
        file.type === "image/png" || file.type === "image/jpeg"
          ? "expenseSupport.invalidSize"
          : "expenseSupport.invalidType",
      );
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
      } catch (cause: unknown) {
        if (
          cause instanceof ApiRequestError &&
          cause.info.code === "provider_image_extraction_unavailable"
        ) {
          setSupport({
            ...uploaded.support,
            status: "EXTRACTION_UNAVAILABLE",
            extraction_error: cause.info.code,
          });
          setError("expenseSupport.providerUnavailable");
        } else setError("expenseSupport.extractionFailed");
      }
    } catch {
      setError("expenseSupport.uploadFailed");
    } finally {
      setBusy(false);
    }
  }
  async function confirmDraft() {
    if (support?.status !== "DRAFT_READY" || !draft || busy) return;
    const amount = Number(draft.amount.replaceAll(".", "").replace(",", "."));
    const amountCents = Number.isFinite(amount)
      ? Math.round(amount * 100)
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
  return {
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
    t,
  };
}
