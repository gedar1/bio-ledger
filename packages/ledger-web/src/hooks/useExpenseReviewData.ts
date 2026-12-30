import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import type { Category, Expense } from "../types";

export function useExpenseReviewData({
  token,
  tenantId,
}: Readonly<{ token: string; tenantId: string }>) {
  const { t } = useTranslation();
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [categoryData, expenseData] = await Promise.all([
        apiPost<{ categories: Category[] }>(
          "ledger/accountant/categories/list",
          { tenant_id: tenantId },
          token,
        ),
        apiPost<{ expenses: Expense[] }>(
          "ledger/accountant/expenses/list",
          { tenant_id: tenantId },
          token,
        ),
      ]);
      setCategories(categoryData.categories);
      setExpenses(expenseData.expenses);
    } catch {
      setError(t("errors.generic"));
    }
  }, [tenantId, token, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const setDeducible = useCallback(
    async (categoryId: number, deducible: boolean) => {
      setError(null);
      try {
        const data = await apiPost<{ categories: Category[] }>(
          "ledger/accountant/categories/deducible",
          { tenant_id: tenantId, categoria_id: categoryId, deducible },
          token,
        );
        setCategories(data.categories);
      } catch {
        setError(t("errors.generic"));
      }
    },
    [tenantId, token, t],
  );

  const createExpense = useCallback(
    async (body: Record<string, unknown>) => {
      await apiPost("ledger/accountant/expenses/create", body, token);
      await reload();
    },
    [reload, token],
  );

  const updateExpense = useCallback(
    async (id: number, body: Record<string, unknown>) => {
      await apiPost(
        "ledger/accountant/expenses/update",
        { ...body, id },
        token,
      );
      await reload();
    },
    [reload, token],
  );

  const decideExpense = useCallback(
    async (id: number, decision: "APROBADO" | "RECHAZADO", note?: string) => {
      await apiPost(
        "ledger/accountant/expenses/decide",
        { tenant_id: tenantId, id, decision, note },
        token,
      );
      await reload();
    },
    [reload, tenantId, token],
  );

  const annulExpense = useCallback(
    async (id: number, note: string) => {
      await apiPost(
        "ledger/accountant/expenses/annul",
        { tenant_id: tenantId, id, note },
        token,
      );
      await reload();
    },
    [reload, tenantId, token],
  );

  return {
    categories,
    expenses,
    error,
    reload,
    setDeducible,
    createExpense,
    updateExpense,
    decideExpense,
    annulExpense,
  };
}
