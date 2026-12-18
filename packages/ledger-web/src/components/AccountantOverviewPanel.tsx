import { useTranslation } from "react-i18next";
import { eur } from "../shared";
import type { AccountantClientOverview, AccountantOverview } from "../types";
import Stat from "@/shared/components/stat";
import circle_check from "@/assets/icons/circle-check.svg";
import circle_dashed_check from "@/assets/icons/circle-dashed-check.svg";
import sticky_note_x from "@/assets/icons/sticky-note-x.svg";

// function Stat({ label, value }: Readonly<{ label: string; value: string }>) {
//   return (
//     <div className="flex flex-row rounded-lg border border-hairline-soft p-4">
//       <p className="text-xs text-steel">{label}</p>
//       <p className="mt-2 text-xl font-medium tabular-nums">{value}</p>
//     </div>
//   );
// }

export function AccountantOverviewPanel({
  overview,
  clientOverview,
  onPendingClick,
  onWithoutSupportClick,
  onStatementClick,
}: Readonly<{
  overview: AccountantOverview | null;
  clientOverview: AccountantClientOverview | null;
  onPendingClick?: () => void;
  onWithoutSupportClick?: () => void;
  onStatementClick?: () => void;
}>) {
  const { t } = useTranslation();
  const selected = clientOverview;

  if (selected) {
    return (
      <section
        id={`info-client-${selected.tenant_id}`}
        className="flex flex-col gap-5 rounded-lg border border-hairline-soft p-5"
      >
        <div className="flex flex-row items-center justify-between gap-2 rounded-lg border-2 border-gray-200 p-5">
          <h3 className="font-serif text-2xl">{selected.display_name}</h3>
          <Stat
            label={selected.tenant_id}
            value={selected.tenant_id}
            tone="warning"
          />
          {onStatementClick && (
            <button
              type="button"
              onClick={onStatementClick}
              className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
            >
              {t("nav.statement")}
            </button>
          )}
        </div>
        <div className="flex flex-row gap-4 items-center flex-wrap rounded-lg border-2 border-gray-200 p-5">
          {onPendingClick ? (
            <button
              type="button"
              onClick={onPendingClick}
              aria-label={t("chat.viewPendingTitle")}
              className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <Stat
                label={t("expenses.status.PENDIENTE")}
                value={`${selected.pending_count} · ${eur(selected.pending_cents)}`}
                tone="warning"
                iconSrc={circle_dashed_check}
                size="w-5 h-5"
              />
            </button>
          ) : (
            <Stat
              label={t("expenses.status.PENDIENTE")}
              value={`${selected.pending_count} · ${eur(selected.pending_cents)}`}
              tone="warning"
              iconSrc={circle_dashed_check}
              size="w-5 h-5"
            />
          )}
          <Stat
            label={t("statement.approvedTotal")}
            value={eur(selected.approved_current_month_cents)}
            tone="success"
            iconSrc={circle_check}
            size="w-5 h-5"
          />
          {onWithoutSupportClick ? (
            <button
              type="button"
              onClick={onWithoutSupportClick}
              aria-label={t("statement.pendingNoSupport")}
              className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <Stat
                label={t("statement.pendingNoSupport")}
                value={String(selected.without_support_count)}
                tone="neutral"
                showLabel
                iconSrc={sticky_note_x}
              />
            </button>
          ) : (
            <Stat
              label={t("statement.pendingNoSupport")}
              value={String(selected.without_support_count)}
              tone="neutral"
              showLabel
              iconSrc={sticky_note_x}
            />
          )}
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
                    <th className="px-3 py-2 text-right">
                      {t("expenses.amount")}
                    </th>
                    <th className="px-3 py-2">{t("expenses.state")}</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.recent_expenses.map((expense) => (
                    <tr
                      key={expense.id}
                      className="border-t border-hairline-soft"
                    >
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
    <section
      id={`info-clients-accountant`}
      className="flex flex-col gap-5 rounded-lg border border-hairline-soft p-5"
    >
      <div className="flex flex-row gap-4 items-center ">
        <h3 className="font-serif text-xl">{t("statement.title")}</h3>
      </div>
      <div className="flex flex-row gap-4 flex-wrap">
        <Stat
          label={t("clients.title")}
          value={String(overview.clients_count)}
          showLabel
        />
        <Stat
          label={t("statement.approvedTotal")}
          value={eur(overview.approved_current_month_cents)}
          tone="success"
          iconSrc={circle_check}
          size="w-5 h-5"
        />
        {onPendingClick ? (
          <button
            type="button"
            onClick={onPendingClick}
            aria-label={t("chat.viewPendingAllTitle")}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <Stat
              label={t("expenses.status.PENDIENTE")}
              value={`${overview.pending_count} · ${eur(overview.pending_cents)}`}
              tone="warning"
              iconSrc={circle_dashed_check}
              size="w-5 h-5"
            />
          </button>
        ) : (
          <Stat
            label={t("expenses.status.PENDIENTE")}
            value={`${overview.pending_count} · ${eur(overview.pending_cents)}`}
            tone="warning"
            iconSrc={circle_dashed_check}
            size="w-5 h-5"
          />
        )}
        {onWithoutSupportClick ? (
          <button
            type="button"
            onClick={onWithoutSupportClick}
            aria-label={t("statement.pendingNoSupport")}
            className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <Stat
              label={t("statement.pendingNoSupport")}
              value={String(overview.without_support_count)}
              tone="neutral"
              showLabel
              iconSrc={sticky_note_x}
            />
          </button>
        ) : (
          <Stat
            label={t("statement.pendingNoSupport")}
            value={String(overview.without_support_count)}
            tone="neutral"
            showLabel
            iconSrc={sticky_note_x}
          />
        )}
      </div>
    </section>
  );
}
