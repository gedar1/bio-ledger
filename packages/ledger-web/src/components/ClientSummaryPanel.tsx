import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import { eur } from "@/shared";
import type { Category, Expense } from "@/types";

type InsightMode = "trend" | "category";

type InsightExpense = Pick<
  Expense,
  "fecha" | "importe_cents" | "estado" | "categoria_id"
>;

export function ClientSummaryPanel({ token }: Readonly<{ token: string }>) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<InsightMode>("trend");
  const [expenses, setExpenses] = useState<InsightExpense[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const [expenseData, categoryData] = await Promise.all([
        apiPost<{ expenses: InsightExpense[] }>(
          "ledger/expenses/list",
          {},
          token,
        ),
        apiPost<{ categories: Category[] }>(
          "ledger/categories/list",
          {},
          token,
        ),
      ]);
      setExpenses(expenseData.expenses);
      setCategories(categoryData.categories);
      setError(false);
    } catch {
      setError(true);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const months = useMemo(() => {
    const current = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        Date.UTC(
          current.getUTCFullYear(),
          current.getUTCMonth() - (5 - index),
          1,
        ),
      );
      return date.toISOString().slice(0, 7);
    });
  }, []);

  const monthlyValues = useMemo(
    () =>
      months.map((month) => ({
        month,
        approved: expenses
          .filter(
            (expense) =>
              expense.fecha.startsWith(month) && expense.estado === "APROBADO",
          )
          .reduce((total, expense) => total + expense.importe_cents, 0),
        pending: expenses
          .filter(
            (expense) =>
              expense.fecha.startsWith(month) && expense.estado === "PENDIENTE",
          )
          .reduce((total, expense) => total + expense.importe_cents, 0),
      })),
    [expenses, months],
  );

  const categoryValues = useMemo(() => {
    const names = new Map(
      categories.map((category) => [category.id, category.nombre]),
    );
    const totals = new Map<number, number>();
    for (const expense of expenses) {
      if (expense.estado === "ANULADO" || expense.categoria_id == null)
        continue;
      totals.set(
        expense.categoria_id,
        (totals.get(expense.categoria_id) ?? 0) + expense.importe_cents,
      );
    }
    return [...totals.entries()]
      .map(([id, total]) => ({ name: names.get(id) ?? String(id), total }))
      .sort((left, right) => right.total - left.total)
      .slice(0, 5);
  }, [categories, expenses]);

  const maxCategory = Math.max(...categoryValues.map((item) => item.total), 1);

  return (
    <aside className="flex flex-col gap-3 rounded-lg border border-hairline-soft bg-canvas p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-serif text-xl text-ink">Insights</h3>
        <div className="flex rounded border border-hairline-soft p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("trend")}
            className={`rounded px-2 py-1 ${mode === "trend" ? "bg-primary text-canvas" : "text-steel"}`}
          >
            6 meses
          </button>
          <button
            type="button"
            onClick={() => setMode("category")}
            className={`rounded px-2 py-1 ${mode === "category" ? "bg-primary text-canvas" : "text-steel"}`}
          >
            {t("expenses.category")}
          </button>
        </div>
      </div>
      {error ? (
        <p className="text-sm text-steel">{t("errors.generic")}</p>
      ) : mode === "trend" ? (
        <MonthlyTrend values={monthlyValues} />
      ) : categoryValues.length > 0 ? (
        <div className="flex flex-col gap-3">
          {categoryValues.map((item) => (
            <div key={item.name} className="flex flex-col gap-1 text-xs">
              <div className="flex justify-between gap-2 text-steel">
                <span className="truncate">{item.name}</span>
                <span>{eur(item.total)}</span>
              </div>
              <div className="h-2 rounded bg-surface">
                <div
                  className="h-2 rounded bg-primary"
                  style={{ width: `${(item.total / maxCategory) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-steel">{t("expenses.empty")}</p>
      )}
    </aside>
  );
}

function MonthlyTrend({
  values,
}: Readonly<{
  values: { month: string; approved: number; pending: number }[];
}>) {
  const max = Math.max(
    ...values.flatMap((item) => [item.approved, item.pending]),
    1,
  );
  const points = values.map((item, index) => ({
    x: values.length === 1 ? 50 : (index / (values.length - 1)) * 100,
    approved: 100 - (item.approved / max) * 85,
    pending: 100 - (item.pending / max) * 85,
  }));
  const line = (key: "approved" | "pending") =>
    points.map((point) => `${point.x},${point[key]}`).join(" ");
  return (
    <div className="flex flex-col gap-2">
      <svg
        viewBox="0 0 100 100"
        className="h-32 w-full overflow-visible"
        role="img"
        aria-label="Evolución de gastos aprobados y pendientes"
      >
        <polyline
          points={line("approved")}
          fill="none"
          stroke="#fa520f"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          points={line("pending")}
          fill="none"
          stroke="#94a3b8"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex justify-between text-[10px] text-steel">
        <span>{values[0]?.month}</span>
        <span>{values.at(-1)?.month}</span>
      </div>
      <div className="flex gap-3 text-[10px] text-steel">
        <span>
          <i className="mr-1 inline-block h-2 w-2 rounded-full bg-primary" />
          Aprobados
        </span>
        <span>
          <i className="mr-1 inline-block h-2 w-2 rounded-full bg-slate-400" />
          Pendientes
        </span>
      </div>
    </div>
  );
}
