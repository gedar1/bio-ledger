import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import { ExpenseSupportReview } from "./ExpenseSupportReview";
import { emptyForm, parseEuroToCents, VAT_RATES } from "../shared";
import type {
  AccountantExpenseAction,
  Category,
  ClientRow,
  Expense,
  ExpenseForm,
} from "../types";

function formFromAction(action: AccountantExpenseAction): ExpenseForm {
  return {
    ...emptyForm(),
    ...(action.extracted.fecha ? { fecha: action.extracted.fecha } : {}),
    ...(action.extracted.importe_cents
      ? {
          amount: (action.extracted.importe_cents / 100)
            .toFixed(2)
            .replace(".", ","),
        }
      : {}),
    ...(action.extracted.tasa_btw === undefined
      ? {}
      : { tasa_btw: action.extracted.tasa_btw }),
    ...(action.extracted.categoria_id === undefined
      ? {}
      : { categoria_id: action.extracted.categoria_id }),
  };
}

export function AccountantExpenseCapture({
  token,
  action,
  clients,
  onCreated,
  onCategoriesLoaded,
}: Readonly<{
  token: string;
  action: AccountantExpenseAction;
  clients: readonly ClientRow[];
  onCreated: (message: string) => void;
  onCategoriesLoaded: (categories: readonly Category[]) => void;
}>) {
  const { t } = useTranslation();
  const [selectedClient, setSelectedClient] = useState(
    action.suggested_client?.tenant_id ?? "",
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<ExpenseForm>(() => formFromAction(action));
  const [error, setError] = useState<string | null>(null);
  const [createdExpense, setCreatedExpense] = useState<Expense | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const field =
    "h-10 rounded-lg border border-hairline-strong px-3 text-ink focus:border-2 focus:border-primary focus:outline-none";

  useEffect(() => {
    if (dirty) return;
    setSelectedClient(action.suggested_client?.tenant_id ?? "");
    setForm(formFromAction(action));
    setSubmitting(false);
    setCreatedExpense(null);
    setError(null);
  }, [action, dirty]);

  useEffect(() => {
    if (!selectedClient) {
      setCategories([]);
      onCategoriesLoaded([]);
      return;
    }
    let cancelled = false;
    void apiPost<{ categories: Category[] }>(
      "ledger/accountant/categories/list",
      { tenant_id: selectedClient },
      token,
    )
      .then((data) => {
        if (!cancelled) {
          setCategories(data.categories);
          onCategoriesLoaded(data.categories);
        }
      })
      .catch(() => {
        if (!cancelled) setError(t("errors.generic"));
      });
    return () => {
      cancelled = true;
    };
  }, [selectedClient, token, t, onCategoriesLoaded]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    const amount = parseEuroToCents(form.amount);
    if (!selectedClient || amount === null || form.categoria_id === "") {
      setError(t("expenses.invalidAmount"));
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiPost<{ expense: Expense }>(
        "ledger/accountant/expenses/create",
        {
          tenant_id: selectedClient,
          fecha: form.fecha,
          importe_cents: amount,
          tasa_btw: form.tasa_btw,
          concepto: form.concepto.trim(),
          categoria_id: form.categoria_id,
          con_soporte: form.con_soporte,
        },
        token,
      );
      const client = clients.find((item) => item.tenant_id === selectedClient);
      if (form.con_soporte) {
        setCreatedExpense(result.expense);
        return;
      }
      onCreated(
        t("chat.expenseSaved", {
          client: client?.display_name ?? selectedClient,
          amount: form.amount,
        }),
      );
    } catch {
      setError(t("errors.generic"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="accountant-expense"
      className="rounded-lg border border-beige-deep bg-cream p-6"
    >
      <h3 className="font-serif text-2xl">{t("review.newForClient")}</h3>
      <p className="mt-1 text-sm text-steel">
        {action.status === "client_required"
          ? t("clients.displayName")
          : t("expenses.save")}
      </p>
      <form
        onSubmit={(event) => void submit(event)}
        className="mt-5 grid gap-4 md:grid-cols-2"
      >
        <label className="flex flex-col gap-1 text-sm text-slate md:col-span-2">
          {t("clients.displayName")}
          <select
            required
            value={selectedClient}
            onChange={(event) => {
              setDirty(true);
              setSelectedClient(event.target.value);
            }}
            className={field}
          >
            <option value="" />
            {clients.map((client) => (
              <option key={client.tenant_id} value={client.tenant_id}>
                {client.display_name} ({client.tenant_id})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-slate">
          {t("expenses.date")}
          <input
            type="date"
            required
            value={form.fecha}
            onChange={(event) => {
              setDirty(true);
              setForm({ ...form, fecha: event.target.value });
            }}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-slate">
          {t("expenses.amount")}
          <input
            required
            inputMode="decimal"
            value={form.amount}
            onChange={(event) => {
              setDirty(true);
              setForm({ ...form, amount: event.target.value });
            }}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-slate">
          {t("expenses.vat")}
          <select
            value={form.tasa_btw}
            onChange={(event) => {
              setDirty(true);
              setForm({
                ...form,
                tasa_btw: Number(event.target.value) as ExpenseForm["tasa_btw"],
              });
            }}
            className={field}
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
            required
            value={form.categoria_id}
            onChange={(event) => {
              setDirty(true);
              setForm({
                ...form,
                categoria_id:
                  event.target.value === "" ? "" : Number(event.target.value),
              });
            }}
            className={field}
          >
            <option value="" />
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
            required
            value={form.concepto}
            onChange={(event) => {
              setDirty(true);
              setForm({ ...form, concepto: event.target.value });
            }}
            className={field}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate">
          <input
            type="checkbox"
            checked={form.con_soporte}
            onChange={(event) => {
              setDirty(true);
              setForm({ ...form, con_soporte: event.target.checked });
            }}
          />
          {t("expenses.support")}
        </label>
        <div className="flex items-center justify-end md:col-span-2">
          <button
            type="submit"
            disabled={submitting}
            className="h-10 rounded-lg bg-primary px-5 text-sm font-medium text-on-primary disabled:opacity-50"
          >
            {submitting ? t("expenses.saving") : t("expenses.save")}
          </button>
        </div>
      </form>
      {error && <p className="mt-4 text-sm text-primary-deep">{error}</p>}
      {createdExpense && selectedClient && (
        <ExpenseSupportReview
          token={token}
          tenantId={selectedClient}
          expense={createdExpense}
          role="accountant"
          categories={categories}
          onChanged={() =>
            onCreated(
              t("chat.expenseSaved", {
                client:
                  clients.find((item) => item.tenant_id === selectedClient)
                    ?.display_name ?? selectedClient,
                amount: form.amount,
              }),
            )
          }
        />
      )}
    </section>
  );
}
