import { join } from "node:path";
import { ExpenseMolecule, type Expense } from "../../molecules/ExpenseMolecule.js";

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
    (expense) => expense.estado === "APROBADO" && !expense.con_soporte,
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

function recentExpenses(expenses: readonly Expense[]): AccountantRecentExpense[] {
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
