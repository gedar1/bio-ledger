import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import { eur } from "@/shared";
import type { StatementData } from "../pages/StatementPage";
import Stat from "@/shared/components/stat";

export function ClientWorkspaceHeader({
  token,
  panel,
  showExpenseForm,
  onPanelChange,
  onToggleExpenseForm,
}: Readonly<{
  token: string;
  panel: "chat" | "expenses" | "statement";
  showExpenseForm: boolean;
  onPanelChange: (panel: "chat" | "expenses" | "statement") => void;
  onToggleExpenseForm: () => void;
}>) {
  const { t } = useTranslation();
  const [identity, setIdentity] = useState<{
    tenant_id: string;
    display_name?: string;
  } | null>(null);
  const [statement, setStatement] = useState<StatementData | null>(null);

  const load = useCallback(async () => {
    try {
      const [me, current] = await Promise.all([
        apiPost<{ tenant_id: string; display_name?: string }>(
          "tenant/auth/me",
          {},
          token,
        ),
        apiPost<{ statement: StatementData }>(
          "ledger/statement",
          { periodo: new Date().toISOString().slice(0, 7) },
          token,
        ),
      ]);
      setIdentity(me);
      setStatement(current.statement);
    } catch {
      setIdentity(null);
      setStatement(null);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const displayName =
    identity?.display_name || identity?.tenant_id || "Cliente";

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline-soft pb-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-serif text-2xl text-ink">
            {displayName}
          </h2>
          {identity?.tenant_id ? (
            <span className="text-xs text-steel">{identity.tenant_id}</span>
          ) : null}
        </div>
        {statement ? (
          <div className="flex flex-wrap gap-2 text-xs">
            <Stat
              label={t("statement.approvedTotal")}
              showLabel={true}
              value={eur(statement.aprobados.total_cents)}
              tone="success"
            />
            <Stat
              label={t("statement.pendingTotal")}
              showLabel={true}
              value={eur(statement.pendientes.total_cents)}
              tone="warning"
            />
            <Stat
              label={t("statement.voidedTotal")}
              showLabel={true}
              value={eur(statement.anulados.total_cents)}
              tone="danger"
            />
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onPanelChange("statement")}
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${panel === "statement" ? "border-primary bg-primary text-canvas" : "border-hairline-soft text-slate"}`}
        >
          {t("statement.title")}
        </button>
        <button
          type="button"
          onClick={() => onPanelChange("expenses")}
          className={`rounded-lg border px-3 py-2 text-xs font-medium ${panel === "expenses" ? "border-primary bg-primary text-canvas" : "border-hairline-soft text-slate"}`}
        >
          {t("nav.expenses")}
        </button>
        {panel === "expenses" ? (
          <button
            type="button"
            onClick={onToggleExpenseForm}
            className="rounded-lg border border-primary px-3 py-2 text-xs font-medium text-ink"
          >
            {showExpenseForm
              ? t("chat.backToOverview")
              : t("expenses.newExpense")}
          </button>
        ) : null}
      </div>
    </header>
  );
}

// function Metric({
//   label,
//   value,
//   tone,
// }: Readonly<{
//   label: string;
//   value: string;
//   tone: "green" | "amber" | "plain";
// }>) {
//   const color =
//     tone === "green"
//       ? "border-emerald-200 bg-emerald-50"
//       : tone === "amber"
//         ? "border-amber-200 bg-amber-50"
//         : "border-hairline-soft bg-canvas";
//   return (
//     <span className={`rounded-lg border px-2 py-1 ${color}`}>
//       <span className="mr-1 text-steel">{label}</span>
//       <strong className="text-ink">{value}</strong>
//     </span>
//   );
// }
