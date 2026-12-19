import type { ExpenseSupport } from "./expenseSupport";

export interface AccountantPendingExpense {
  id: number;
  tenant_id: string;
  display_name: string;
  fecha: string;
  concepto: string;
  importe_cents: number;
  tasa_btw: 0 | 9 | 21;
  categoria_id: number;
  con_soporte: boolean;
  estado: "PENDIENTE" | "APROBADO";
  expense_support?: ExpenseSupport | null;
}

export interface AccountantPendingExpenses {
  expenses: AccountantPendingExpense[];
  count: number;
  total_cents: number;
  has_more: boolean;
}
