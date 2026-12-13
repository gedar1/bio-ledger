import { useTranslation } from "react-i18next";
import { eur } from "../shared";
import type {
  AccountantClientOverview,
  AccountantOverview,
} from "../types";

function Stat({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="rounded-lg border border-hairline-soft p-4">
      <p className="text-xs text-steel">{label}</p>
      <p className="mt-2 text-xl font-medium tabular-nums">{value}</p>
    </div>
  );
}

export function AccountantOverviewPanel({
  overview,
  clientOverview,
}: Readonly<{
  overview: AccountantOverview | null;
  clientOverview: AccountantClientOverview | null;
}>) {
  const { t } = useTranslation();
  const selected = clientOverview;

  if (selected) {
    return (
      <section className="flex flex-col gap-5 rounded-lg border border-hairline-soft p-5">
        <div>
          <p className="text-xs text-steel">{t("clients.displayName")}</p>
          <h3 className="font-serif text-2xl">{selected.display_name}</h3>
          <p className="font-mono text-xs text-steel">{selected.tenant_id}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat
            label={t("expenses.status.PENDIENTE")}
            value={`${selected.pending_count} · ${eur(selected.pending_cents)}`}
          />
          <Stat
            label={t("statement.approvedTotal")}
            value={eur(selected.approved_current_month_cents)}
          />
          <Stat
            label={t("statement.noSupport")}
            value={String(selected.without_support_count)}
          />
        </div>
        <div>
          <h4 className="mb-3 text-sm font-medium">{t("nav.expenses")}</h4>
          {selected.recent_expenses.length === 0 ? (
            <p className="text-sm text-steel">{t("expenses.empty")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-hairline-soft">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface text-steel">
                  <tr>
                    <th className="px-3 py-2">{t("expenses.date")}</th>
                    <th className="px-3 py-2">{t("expenses.concept")}</th>
                    <th className="px-3 py-2 text-right">{t("expenses.amount")}</th>
                    <th className="px-3 py-2">{t("expenses.state")}</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.recent_expenses.map((expense) => (
                    <tr key={expense.id} className="border-t border-hairline-soft">
                      <td className="px-3 py-2">{expense.fecha}</td>
                      <td className="px-3 py-2">{expense.concepto}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {eur(expense.importe_cents)}
                      </td>
                      <td className="px-3 py-2 text-steel">
                        {t(`expenses.status.${expense.estado}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    );
  }

  if (!overview) {
    return (
      <div className="flex min-h-[16rem] items-center justify-center rounded-lg border border-dashed border-hairline-strong p-6 text-center text-sm text-steel">
        {t("expenses.empty")}
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-5 rounded-lg border border-hairline-soft p-5">
      <div>
        <p className="text-xs text-steel">{t("nav.clients")}</p>
        <h3 className="font-serif text-2xl">{t("statement.title")}</h3>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat label={t("clients.title")} value={String(overview.clients_count)} />
        <Stat
          label={t("expenses.status.PENDIENTE")}
          value={`${overview.pending_count} · ${eur(overview.pending_cents)}`}
        />
        <Stat
          label={t("statement.approvedTotal")}
          value={eur(overview.approved_current_month_cents)}
        />
        <Stat
          label={t("statement.noSupport")}
          value={String(overview.without_support_count)}
        />
      </div>
    </section>
  );
}
