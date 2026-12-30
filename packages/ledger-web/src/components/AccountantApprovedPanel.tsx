import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import { getOrLoad, resourceKey, sessionScope } from "../cache/resourceCache";
import { eur } from "../shared";
import type {
  AccountantPendingExpense,
  AccountantPendingExpenses,
} from "../types";

export function AccountantApprovedPanel({
  token,
  tenantId,
  onBack,
}: Readonly<{ token: string; tenantId?: string | null; onBack: () => void }>) {
  const { t } = useTranslation();
  const [data, setData] = useState<AccountantPendingExpenses | null>(null);
  const [selected, setSelected] = useState<AccountantPendingExpense | null>(
    null,
  );
  const [error, setError] = useState(false);
  const scope = sessionScope("accountant", token, tenantId ?? undefined);
  const approvedKey = resourceKey(scope, "accountant/approved-expenses", {
    tenant_id: tenantId ?? null,
  });

  useEffect(() => {
    let cancelled = false;
    void getOrLoad(approvedKey, () =>
      apiPost<AccountantPendingExpenses>(
        "accountant/approved-expenses",
        tenantId ? { tenant_id: tenantId } : {},
        token,
      ),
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
  }, [approvedKey, tenantId, token]);

  if (error)
    return (
      <section className="rounded-lg border border-hairline-soft p-5 text-sm text-primary-deep">
        {t("errors.generic")}
      </section>
    );
  if (!data)
    return (
      <section className="rounded-lg border border-hairline-soft p-5 text-sm text-steel">
        {t("chat.thinking")}
      </section>
    );

  return (
    <section className="flex h-full min-h-0 flex-col gap-5 rounded-lg border border-hairline-soft p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-2xl">
            {tenantId
              ? t("chat.viewApprovedTitle")
              : t("chat.viewApprovedAllTitle")}
          </h3>
          <p className="mt-1 text-sm text-steel">
            {t("statement.approvedTotal")} · {data.count} ·{" "}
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
      </div>
      {data.expenses.length === 0 ? (
        <p className="text-sm text-steel">{t("expenses.empty")}</p>
      ) : (
        <div className="soft-scroll min-h-0 min-w-0 flex-1 overflow-auto rounded-lg border border-hairline-soft">
          <table
            className={`${tenantId ? "min-w-[680px]" : "min-w-[820px]"} w-full text-left text-sm`}
          >
            <thead className="bg-surface text-steel">
              <tr>
                {!tenantId && (
                  <th className="whitespace-nowrap px-3 py-2">
                    {t("clients.displayName")}
                  </th>
                )}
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
                  {t("review.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.expenses.map((expense) => (
                <tr
                  key={`${expense.tenant_id}:${expense.id}`}
                  className="border-t border-hairline-soft"
                >
                  {!tenantId && (
                    <td className="whitespace-nowrap px-3 py-2 font-medium">
                      {expense.display_name}
                    </td>
                  )}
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
                  <td className="whitespace-nowrap px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setSelected(expense)}
                      className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
                    >
                      {t("review.open")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <aside className="rounded-lg border border-hairline-soft bg-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-steel">{selected.display_name}</p>
              <h4 className="font-serif text-xl">{selected.concepto}</h4>
              <p className="mt-1 text-sm text-steel">
                {selected.fecha} · {eur(selected.importe_cents)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-steel hover:text-ink"
            >
              {t("review.cancel")}
            </button>
          </div>
          <p className="mt-3 text-sm text-steel">
            {selected.con_soporte
              ? t("expenses.support")
              : t("review.noSupport")}
          </p>
        </aside>
      )}
    </section>
  );
}
