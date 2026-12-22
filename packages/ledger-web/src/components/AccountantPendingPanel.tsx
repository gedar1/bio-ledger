import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import { ExpenseSupportReview } from "./ExpenseSupportReview";
import { eur, parseEuroToCents, VAT_RATES } from "../shared";
import type {
  AccountantPendingExpense,
  AccountantPendingExpenses,
  Category,
} from "../types";

interface EditForm {
  fecha: string;
  amount: string;
  tasa_btw: (typeof VAT_RATES)[number];
  categoria_id: number;
  concepto: string;
  con_soporte: boolean;
}

function formFromExpense(expense: AccountantPendingExpense): EditForm {
  return {
    fecha: expense.fecha,
    amount: (expense.importe_cents / 100).toFixed(2).replace(".", ","),
    tasa_btw: expense.tasa_btw,
    categoria_id: expense.categoria_id,
    concepto: expense.concepto,
    con_soporte: expense.con_soporte,
  };
}

export function AccountantPendingPanel({
  token,
  tenantId,
  withoutSupportOnly = false,
  onBack,
  onChanged,
}: Readonly<{
  token: string;
  tenantId?: string | null;
  withoutSupportOnly?: boolean;
  onBack: () => void;
  onChanged?: () => void;
}>) {
  const { t } = useTranslation();
  const [data, setData] = useState<AccountantPendingExpenses | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<AccountantPendingExpense | null>(
    null,
  );
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);

  async function load() {
    setError(false);
    try {
      const next = await apiPost<AccountantPendingExpenses>(
        "accountant/pending-expenses",
        {
          ...(tenantId ? { tenant_id: tenantId } : {}),
          without_support: withoutSupportOnly,
        },
        token,
      );
      setData(next);
    } catch {
      setError(true);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void apiPost<AccountantPendingExpenses>(
      "accountant/pending-expenses",
      {
        ...(tenantId ? { tenant_id: tenantId } : {}),
        without_support: withoutSupportOnly,
      },
      token,
    )
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [tenantId, token, withoutSupportOnly]);

  function selectExpense(expense: AccountantPendingExpense) {
    setSelected(expense);
    setNote("");
    setEditing(false);
    setEditForm(null);
    setActionError(false);
  }

  async function decide(decision: "APROBADO" | "RECHAZADO") {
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
      await load();
      onChanged?.();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  }

  async function startEdit() {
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
  }

  async function saveEdit() {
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
      await load();
      onChanged?.();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <section className="rounded-lg border border-hairline-soft p-5">
        <p className="text-sm text-primary-deep">{t("errors.generic")}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section
        id="accountant-pending-panel-no-data"
        className="rounded-lg border border-hairline-soft p-5"
      >
        <p className="text-sm text-steel">{t("chat.thinking")}</p>
      </section>
    );
  }

  return (
    <section
      id="accountant-pending-panel"
      className="flex h-full min-h-0 flex-col gap-5 rounded-lg border border-hairline-soft p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-serif text-2xl lg:text-lg">
            {withoutSupportOnly
              ? t("chat.viewPendingNoSupportTitle")
              : tenantId
                ? t("chat.viewPendingTitle")
                : t("chat.viewPendingAllTitle")}
          </span>
          <p className="mt-1 text-sm text-steel">
            {withoutSupportOnly
              ? t("statement.pendingNoSupport")
              : t("expenses.status.PENDIENTE")}{" "}
            · {data.count} · {eur(data.total_cents)}
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
        >
          {t("chat.backToOverview")}
        </button>
        {data.has_more && (
          <p className="text-xs text-steel">{t("chat.pendingLimited")}</p>
        )}
      </div>

      {data.expenses.length === 0 ? (
        <p className="text-sm text-steel">{t("expenses.empty")}</p>
      ) : (
        <div className="soft-scroll min-h-0 min-w-0 flex-1 overflow-auto rounded-lg border border-hairline-soft">
          <table
            className={`${tenantId ? "min-w-[680px]" : "min-w-[820px]"} w-full text-left text-sm`}
          >
            <thead className="bg-surface text-steel">
              <tr>
                {!tenantId && (
                  <th className="whitespace-nowrap px-3 py-2">
                    {t("clients.displayName")}
                  </th>
                )}
                <th className="whitespace-nowrap px-3 py-2">
                  {t("expenses.date")}
                </th>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("expenses.concept")}
                </th>
                <th className="whitespace-nowrap px-3 py-2 text-right">
                  {t("expenses.amount")}
                </th>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("review.noSupport")}
                </th>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("review.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.expenses.map((expense) => (
                <tr
                  key={`${expense.tenant_id}:${expense.id}`}
                  className={`border-t border-hairline-soft ${selected?.id === expense.id && selected.tenant_id === expense.tenant_id ? "bg-cream" : ""}`}
                >
                  {!tenantId && (
                    <td className="whitespace-nowrap px-3 py-2 font-medium">
                      {expense.display_name}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-2">
                    {expense.fecha}
                  </td>
                  <td
                    className="max-w-[18rem] overflow-hidden text-ellipsis whitespace-nowrap px-3 py-2"
                    title={expense.concepto}
                  >
                    {expense.concepto}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {eur(expense.importe_cents)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-steel">
                    {expense.con_soporte ? "—" : t("review.noSupport")}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    <button
                      type="button"
                      onClick={() => selectExpense(expense)}
                      className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
                    >
                      {t("review.open")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <aside className="max-h-[45%] overflow-y-auto rounded-lg border border-beige-deep bg-cream p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs text-steel">{selected.display_name}</p>
              <h4 className="font-serif text-xl">{selected.concepto}</h4>
              <p className="mt-1 text-sm text-steel">
                {selected.fecha} · {eur(selected.importe_cents)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-steel hover:text-ink"
            >
              {t("review.cancel")}
            </button>
          </div>

          {editing && editForm ? (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm text-slate">
                {t("expenses.date")}
                <input
                  type="date"
                  value={editForm.fecha}
                  onChange={(event) =>
                    setEditForm({ ...editForm, fecha: event.target.value })
                  }
                  className="h-10 rounded-lg border border-hairline-strong px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-slate">
                {t("expenses.amount")}
                <input
                  value={editForm.amount}
                  onChange={(event) =>
                    setEditForm({ ...editForm, amount: event.target.value })
                  }
                  className="h-10 rounded-lg border border-hairline-strong px-3"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm text-slate">
                {t("expenses.vat")}
                <select
                  value={editForm.tasa_btw}
                  onChange={(event) =>
                    setEditForm({
                      ...editForm,
                      tasa_btw: Number(
                        event.target.value,
                      ) as EditForm["tasa_btw"],
                    })
                  }
                  className="h-10 rounded-lg border border-hairline-strong px-3"
                >
                  {VAT_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}%
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm text-slate">
                {t("expenses.category")}
                <select
                  value={editForm.categoria_id}
                  onChange={(event) =>
                    setEditForm({
                      ...editForm,
                      categoria_id: Number(event.target.value),
                    })
                  }
                  className="h-10 rounded-lg border border-hairline-strong px-3"
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm text-slate md:col-span-2">
                {t("expenses.concept")}
                <input
                  value={editForm.concepto}
                  onChange={(event) =>
                    setEditForm({ ...editForm, concepto: event.target.value })
                  }
                  className="h-10 rounded-lg border border-hairline-strong px-3"
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-slate">
                <input
                  type="checkbox"
                  checked={editForm.con_soporte}
                  onChange={(event) =>
                    setEditForm({
                      ...editForm,
                      con_soporte: event.target.checked,
                    })
                  }
                />
                {t("expenses.support")}
              </label>
              <div className="flex gap-2 md:col-span-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveEdit()}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary disabled:opacity-50"
                >
                  {t("expenses.save")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-hairline-strong px-4 py-2 text-sm text-slate"
                >
                  {t("review.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-4">
              <div>
                <p className="text-xs text-steel">
                  {t("expenses.status.PENDIENTE")}
                </p>
                <p className="text-sm">
                  {selected.con_soporte
                    ? t("expenses.support")
                    : t("review.noSupport")}
                </p>
              </div>
              <ExpenseSupportReview
                token={token}
                tenantId={selected.tenant_id}
                expense={selected}
                role="accountant"
                categories={categories}
                onChanged={() => {
                  setSelected(null);
                  void load();
                  onChanged?.();
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={
                    busy || selected.expense_support?.status !== "CONFIRMED"
                  }
                  title={
                    selected.expense_support?.status === "CONFIRMED"
                      ? undefined
                      : t("expenseSupport.pendingNotice")
                  }
                  onClick={() => void decide("APROBADO")}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {t("review.approve")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void startEdit()}
                  className="rounded-lg border border-hairline-strong px-4 py-2 text-sm text-slate disabled:opacity-50"
                >
                  {t("review.edit")}
                </button>
              </div>
              <div className="flex w-full flex-wrap gap-2">
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={t("review.noteRequired")}
                  className="h-10 min-w-[14rem] flex-1 rounded-lg border border-hairline-strong px-3 text-sm"
                />
                <button
                  type="button"
                  disabled={busy || note.trim().length < 3}
                  onClick={() => void decide("RECHAZADO")}
                  className="rounded-lg border border-hairline-strong px-4 py-2 text-sm text-slate disabled:opacity-50"
                >
                  {t("review.reject")}
                </button>
              </div>
            </div>
          )}
          {actionError && (
            <p className="mt-3 text-sm text-primary-deep">
              {t("errors.generic")}
            </p>
          )}
        </aside>
      )}
    </section>
  );
}
