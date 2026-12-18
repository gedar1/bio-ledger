import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import { eur } from "../shared";
import type { AccountantPendingExpenses } from "../types";

export function AccountantPendingPanel({
  token,
  onBack,
}: Readonly<{
  token: string;
  onBack: () => void;
}>) {
  const { t } = useTranslation();
  const [data, setData] = useState<AccountantPendingExpenses | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(false);
    void apiPost<AccountantPendingExpenses>(
      "accountant/pending-expenses",
      {},
      token,
    )
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (error) {
    return (
      <section className="rounded-lg border border-hairline-soft p-5">
        <p className="text-sm text-primary-deep">{t("errors.generic")}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="rounded-lg border border-hairline-soft p-5">
        <p className="text-sm text-steel">{t("chat.thinking")}</p>
      </section>
    );
  }

  return (
    <section className="flex h-full min-h-0 flex-col gap-5 rounded-lg border border-hairline-soft p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl">
            {t("chat.viewPendingAllTitle")}
          </h3>
          <p className="mt-1 text-sm text-steel">
            {t("expenses.status.PENDIENTE")} · {data.count} ·{" "}
            {eur(data.total_cents)}
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
        >
          {t("chat.backToOverview")}
        </button>
        {data.has_more && (
          <p className="text-xs text-steel">{t("chat.pendingLimited")}</p>
        )}
      </div>

      {data.expenses.length === 0 ? (
        <p className="text-sm text-steel">{t("expenses.empty")}</p>
      ) : (
        <div className="soft-scroll min-h-0 min-w-0 flex-1 overflow-auto rounded-lg border border-hairline-soft">
          <table className="min-w-[760px] w-full text-left text-sm">
            <thead className="bg-surface text-steel">
              <tr>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("clients.displayName")}
                </th>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("expenses.date")}
                </th>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("expenses.concept")}
                </th>
                <th className="whitespace-nowrap px-3 py-2 text-right">
                  {t("expenses.amount")}
                </th>
                <th className="whitespace-nowrap px-3 py-2">
                  {t("review.noSupport")}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.expenses.map((expense) => (
                <tr
                  key={`${expense.tenant_id}:${expense.id}`}
                  className="border-t border-hairline-soft"
                >
                  <td className="whitespace-nowrap px-3 py-2 font-medium">
                    {expense.display_name}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">
                    {expense.fecha}
                  </td>
                  <td
                    className="max-w-[18rem] overflow-hidden text-ellipsis whitespace-nowrap px-3 py-2"
                    title={expense.concepto}
                  >
                    {expense.concepto}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {eur(expense.importe_cents)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-steel">
                    {expense.con_soporte ? "—" : t("review.noSupport")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
