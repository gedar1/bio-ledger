import { useCallback, useEffect, useState } from "react";
import { apiPost } from "../api";
import { parseEuroToCents, VAT_RATES } from "../shared";
import {
  getOrLoad,
  invalidateScope,
  resourceKey,
  sessionScope,
} from "../cache/resourceCache";
import type {
  AccountantPendingExpense,
  AccountantPendingExpenses,
  Category,
} from "../types";

export interface PendingEditForm {
  fecha: string;
  amount: string;
  tasa_btw: (typeof VAT_RATES)[number];
  categoria_id: number;
  concepto: string;
  con_soporte: boolean;
}

function formFromExpense(expense: AccountantPendingExpense): PendingEditForm {
  return {
    fecha: expense.fecha,
    amount: (expense.importe_cents / 100).toFixed(2).replace(".", ","),
    tasa_btw: expense.tasa_btw,
    categoria_id: expense.categoria_id,
    concepto: expense.concepto,
    con_soporte: expense.con_soporte,
  };
}

export function usePendingExpenses({
  token,
  tenantId,
  withoutSupportOnly,
  onChanged,
}: Readonly<{
  token: string;
  tenantId?: string | null;
  withoutSupportOnly: boolean;
  onChanged?: () => void;
}>) {
  const [data, setData] = useState<AccountantPendingExpenses | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<AccountantPendingExpense | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<PendingEditForm | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);

  const scope = sessionScope("accountant", token, tenantId ?? undefined);
  const pendingKey = resourceKey(scope, "accountant/pending-expenses", { tenant_id: tenantId ?? null, without_support: withoutSupportOnly });
  const reload = useCallback(async () => {
    setError(false);
    try {
      const next = await getOrLoad(pendingKey, () => apiPost<AccountantPendingExpenses>(
        "accountant/pending-expenses",
        {
          ...(tenantId ? { tenant_id: tenantId } : {}),
          without_support: withoutSupportOnly,
        },
        token,
      ));
      setData(next);
    } catch {
      setError(true);
    }
  }, [pendingKey, token, tenantId, withoutSupportOnly]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const selectExpense = (expense: AccountantPendingExpense) => {
    setSelected(expense);
    setNote("");
    setEditing(false);
    setEditForm(null);
    setActionError(false);
  };

  const decide = async (decision: "APROBADO" | "RECHAZADO") => {
    if (
      !selected ||
      busy ||
      (decision === "RECHAZADO" && note.trim().length < 3)
    )
      return;
    setBusy(true);
    setActionError(false);
    try {
      await apiPost(
        "ledger/accountant/expenses/decide",
        {
          tenant_id: selected.tenant_id,
          id: selected.id,
          decision,
          ...(decision === "RECHAZADO" ? { note: note.trim() } : {}),
        },
        token,
      );
      setSelected(null);
      setNote("");
      invalidateScope(scope);
      await reload();
      onChanged?.();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setActionError(false);
    try {
      const result = await apiPost<{ categories: Category[] }>(
        "ledger/accountant/categories/list",
        { tenant_id: selected.tenant_id },
        token,
      );
      setCategories(result.categories);
      setEditForm(formFromExpense(selected));
      setEditing(true);
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!selected || !editForm || busy) return;
    const amount = parseEuroToCents(editForm.amount);
    if (amount === null || editForm.concepto.trim() === "") {
      setActionError(true);
      return;
    }
    setBusy(true);
    setActionError(false);
    try {
      await apiPost(
        "ledger/accountant/expenses/update",
        {
          tenant_id: selected.tenant_id,
          id: selected.id,
          fecha: editForm.fecha,
          importe_cents: amount,
          tasa_btw: editForm.tasa_btw,
          categoria_id: editForm.categoria_id,
          concepto: editForm.concepto.trim(),
          con_soporte: editForm.con_soporte,
        },
        token,
      );
      setSelected(null);
      setEditing(false);
      setEditForm(null);
      invalidateScope(scope);
      await reload();
      onChanged?.();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };

  return {
    data,
    error,
    selected,
    setSelected,
    note,
    setNote,
    editing,
    setEditing,
    editForm,
    setEditForm,
    categories,
    busy,
    actionError,
    reload,
    selectExpense,
    decide,
    startEdit,
    saveEdit,
  };
}
