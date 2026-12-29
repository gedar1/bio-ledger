import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import {
  getOrLoad,
  invalidateResource,
  resourceKey,
  sessionScope,
} from "../cache/resourceCache";
import type { Category, Expense } from "../types";

export interface CreateExpenseInput {
  fecha: string;
  importe_cents: number;
  tasa_btw: 0 | 9 | 21;
  concepto: string;
  categoria_id: number | "";
  con_soporte: boolean;
}

export function useClientExpenses(token: string) {
  const { t } = useTranslation();
  const scope = sessionScope("client", token);
  const categoriesKey = resourceKey(scope, "ledger/categories/list");
  const expensesKey = resourceKey(scope, "ledger/expenses/list");
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [categoryData, expenseData] = await Promise.all([
        getOrLoad(categoriesKey, () =>
          apiPost<{ categories: Category[] }>(
            "ledger/categories/list",
            {},
            token,
          ),
        ),
        getOrLoad(expensesKey, () =>
          apiPost<{ expenses: Expense[] }>("ledger/expenses/list", {}, token),
        ),
      ]);
      setCategories(categoryData.categories);
      setExpenses(expenseData.expenses);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setLoading(false);
    }
  }, [categoriesKey, expensesKey, t, token]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createExpense = useCallback(
    async (input: CreateExpenseInput) => {
      await apiPost("ledger/expenses/create", input, token);
      invalidateResource(expensesKey);
      await reload();
    },
    [expensesKey, reload, token],
  );

  return { categories, expenses, loading, error, reload, createExpense };
}
