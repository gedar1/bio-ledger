import { join } from "node:path";
import {
  ExpenseMolecule,
  type Expense,
} from "../../molecules/ExpenseMolecule.js";

const TENANT_ID = /^[a-z0-9-]+$/;

export interface AccountantClientRef {
  readonly tenant_id: string;
  readonly display_name: string;
}

export interface AccountantClientSummary {
  readonly tenant_id: string;
  readonly display_name: string;
  readonly pending_count: number;
  readonly pending_cents: number;
}

export interface AccountantOverview {
  readonly clients_count: number;
  readonly pending_count: number;
  readonly pending_cents: number;
  readonly approved_current_month_cents: number;
  readonly without_support_count: number;
  readonly clients: readonly AccountantClientSummary[];
}

export interface AccountantRecentExpense {
  readonly id: number;
  readonly fecha: string;
  readonly concepto: string;
  readonly importe_cents: number;
  readonly tasa_btw: Expense["tasa_btw"];
  readonly estado: Expense["estado"];
  readonly con_soporte: boolean;
}

export interface AccountantClientOverview {
  readonly tenant_id: string;
  readonly display_name: string;
  readonly pending_count: number;
  readonly pending_cents: number;
  readonly approved_current_month_cents: number;
  readonly without_support_count: number;
  readonly recent_expenses: readonly AccountantRecentExpense[];
}

export interface AccountantPendingExpense {
  readonly id: number;
  readonly tenant_id: string;
  readonly display_name: string;
  readonly fecha: string;
  readonly concepto: string;
  readonly importe_cents: number;
  readonly tasa_btw: Expense["tasa_btw"];
  readonly categoria_id: number;
  readonly con_soporte: boolean;
  readonly estado: "PENDIENTE" | "APROBADO";
  readonly expense_support?: Expense["expense_support"];
}

export interface AccountantPendingExpenses {
  readonly expenses: readonly AccountantPendingExpense[];
  readonly count: number;
  readonly total_cents: number;
  readonly has_more: boolean;
}

const PENDING_EXPENSE_LIMIT = 100;

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function summarizeExpenses(expenses: readonly Expense[]) {
  const month = currentMonth();
  const pending = expenses.filter((expense) => expense.estado === "PENDIENTE");
  const approvedThisMonth = expenses.filter(
    (expense) =>
      expense.estado === "APROBADO" && expense.fecha.startsWith(month),
  );
  const withoutSupport = expenses.filter(
    (expense) => expense.estado === "PENDIENTE" && !expense.con_soporte,
  );
  return {
    pending_count: pending.length,
    pending_cents: pending.reduce(
      (total, expense) => total + expense.importe_cents,
      0,
    ),
    approved_current_month_cents: approvedThisMonth.reduce(
      (total, expense) => total + expense.importe_cents,
      0,
    ),
    without_support_count: withoutSupport.length,
  };
}

function recentExpenses(
  expenses: readonly Expense[],
): AccountantRecentExpense[] {
  return expenses.slice(0, 8).map((expense) => ({
    id: expense.id,
    fecha: expense.fecha,
    concepto: expense.concepto,
    importe_cents: expense.importe_cents,
    tasa_btw: expense.tasa_btw,
    estado: expense.estado,
    con_soporte: expense.con_soporte,
  }));
}

/** Lee resúmenes contables acotados, siempre usando las bases de clientes autorizados. */
export class AccountantOverviewService {
  constructor(private readonly dataDir: string) {}

  async getOverview(
    clients: readonly AccountantClientRef[],
  ): Promise<AccountantOverview> {
    const summaries: AccountantClientSummary[] = [];
    let pendingCount = 0;
    let pendingCents = 0;
    let approvedCurrentMonthCents = 0;
    let withoutSupportCount = 0;

    for (const client of clients) {
      const overview = await this.getClientOverview(client);
      if (!overview) continue;
      summaries.push({
        tenant_id: overview.tenant_id,
        display_name: overview.display_name,
        pending_count: overview.pending_count,
        pending_cents: overview.pending_cents,
      });
      pendingCount += overview.pending_count;
      pendingCents += overview.pending_cents;
      approvedCurrentMonthCents += overview.approved_current_month_cents;
      withoutSupportCount += overview.without_support_count;
    }

    return {
      clients_count: clients.length,
      pending_count: pendingCount,
      pending_cents: pendingCents,
      approved_current_month_cents: approvedCurrentMonthCents,
      without_support_count: withoutSupportCount,
      clients: summaries,
    };
  }

  async getPendingExpenses(
    clients: readonly AccountantClientRef[],
    withoutSupportOnly = false,
  ): Promise<AccountantPendingExpenses> {
    const expenses: AccountantPendingExpense[] = [];

    for (const client of clients) {
      if (!TENANT_ID.test(client.tenant_id)) continue;
      const store = new ExpenseMolecule(
        join(this.dataDir, "tenants", `${client.tenant_id}.db`),
      );
      await store.initialize();
      try {
        for (const expense of store.listExpenses("PENDIENTE")) {
          if (withoutSupportOnly && expense.con_soporte) continue;
          expenses.push({
            id: expense.id,
            tenant_id: client.tenant_id,
            display_name: client.display_name,
            fecha: expense.fecha,
            concepto: expense.concepto,
            importe_cents: expense.importe_cents,
            tasa_btw: expense.tasa_btw,
            categoria_id: expense.categoria_id,
            con_soporte: expense.con_soporte,
            estado: "PENDIENTE",
            expense_support: expense.expense_support,
          });
        }
      } finally {
        await store.dispose();
      }
    }

    expenses.sort(
      (left, right) =>
        left.fecha.localeCompare(right.fecha) || left.id - right.id,
    );

    return {
      expenses: expenses.slice(0, PENDING_EXPENSE_LIMIT),
      count: expenses.length,
      total_cents: expenses.reduce(
        (total, expense) => total + expense.importe_cents,
        0,
      ),
      has_more: expenses.length > PENDING_EXPENSE_LIMIT,
    };
  }

  async getApprovedExpenses(
    clients: readonly AccountantClientRef[],
  ): Promise<AccountantPendingExpenses> {
    const month = currentMonth();
    const expenses: AccountantPendingExpense[] = [];

    for (const client of clients) {
      if (!TENANT_ID.test(client.tenant_id)) continue;
      const store = new ExpenseMolecule(
        join(this.dataDir, "tenants", `${client.tenant_id}.db`),
      );
      await store.initialize();
      try {
        for (const expense of store.listExpenses("APROBADO")) {
          if (!expense.fecha.startsWith(month)) continue;
          expenses.push({
            id: expense.id,
            tenant_id: client.tenant_id,
            display_name: client.display_name,
            fecha: expense.fecha,
            concepto: expense.concepto,
            importe_cents: expense.importe_cents,
            tasa_btw: expense.tasa_btw,
            categoria_id: expense.categoria_id,
            con_soporte: expense.con_soporte,
            estado: "APROBADO",
          });
        }
      } finally {
        await store.dispose();
      }
    }

    expenses.sort(
      (left, right) =>
        right.fecha.localeCompare(left.fecha) || right.id - left.id,
    );
    return {
      expenses: expenses.slice(0, PENDING_EXPENSE_LIMIT),
      count: expenses.length,
      total_cents: expenses.reduce(
        (total, expense) => total + expense.importe_cents,
        0,
      ),
      has_more: expenses.length > PENDING_EXPENSE_LIMIT,
    };
  }

  async getClientOverview(
    client: AccountantClientRef,
  ): Promise<AccountantClientOverview | null> {
    if (!TENANT_ID.test(client.tenant_id)) return null;
    const store = new ExpenseMolecule(
      join(this.dataDir, "tenants", `${client.tenant_id}.db`),
    );
    await store.initialize();
    try {
      const expenses = store.listExpenses();
      return {
        tenant_id: client.tenant_id,
        display_name: client.display_name,
        ...summarizeExpenses(expenses),
        recent_expenses: recentExpenses(expenses),
      };
    } finally {
      await store.dispose();
    }
  }
}
