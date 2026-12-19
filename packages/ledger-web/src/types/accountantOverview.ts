export interface AccountantClientSummary {
  tenant_id: string;
  display_name: string;
  pending_count: number;
  pending_cents: number;
}

export interface AccountantOverview {
  clients_count: number;
  pending_count: number;
  pending_cents: number;
  approved_current_month_cents: number;
  without_support_count: number;
  clients: AccountantClientSummary[];
}

export interface AccountantRecentExpense {
  id: number;
  fecha: string;
  concepto: string;
  importe_cents: number;
  tasa_btw: 0 | 9 | 21;
  estado: "PENDIENTE" | "APROBADO" | "RECHAZADO" | "ANULADO";
  con_soporte: boolean;
}

export interface AccountantClientOverview {
  tenant_id: string;
  display_name: string;
  pending_count: number;
  pending_cents: number;
  approved_current_month_cents: number;
  without_support_count: number;
  recent_expenses: AccountantRecentExpense[];
}
