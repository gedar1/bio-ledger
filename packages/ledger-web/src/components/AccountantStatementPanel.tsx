import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost, ApiRequestError } from "../api";
import { CardInfo, eur, periodFrom } from "../shared";
import type { PeriodKind } from "../types";

interface StatementData {
  periodo: string;
  desde: string;
  hasta: string;
  aprobados: {
    cantidad: number;
    total_cents: number;
    por_categoria: Array<{
      categoria_id: number;
      nombre: string;
      total_cents: number;
    }>;
    por_tasa_btw: Array<{
      tasa: number;
      base_cents: number;
      btw_cents: number;
      total_cents: number;
    }>;
    deducible_cents: number;
    sin_soporte_cents: number;
  };
  anulados: { cantidad: number; total_cents: number };
  pendientes: { cantidad: number; total_cents: number };
}

export function AccountantStatementPanel({
  token,
  tenantId,
  onBack,
}: Readonly<{
  token: string;
  tenantId: string;
  onBack: () => void;
}>) {
  const { t } = useTranslation();
  const now = new Date();
  const [kind, setKind] = useState<PeriodKind>("month");
  const [month, setMonth] = useState(now.toISOString().slice(0, 7));
  const [quarter, setQuarter] = useState(Math.floor(now.getMonth() / 3) + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statement, setStatement] = useState<StatementData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const periodo = periodFrom(kind, month, quarter, year);
    setError(null);
    try {
      const data = await apiPost<{ statement: StatementData }>(
        "ledger/accountant/statement",
        { tenant_id: tenantId, periodo },
        token,
      );
      setStatement(data.statement);
    } catch (cause) {
      setStatement(null);
      setError(
        cause instanceof ApiRequestError && cause.info.status === 422
          ? t("statement.invalidPeriod")
          : t("errors.generic"),
      );
    }
  }, [kind, month, quarter, year, tenantId, token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const panel = "rounded-lg border border-hairline-soft p-4";
  const field =
    "h-10 rounded-lg border border-hairline-strong bg-canvas px-3 text-sm text-ink";

  const summaryCards = [
    {
      id: "approved",
      label: "statement.approvedTotal",
      value: eur(statement?.aprobados.total_cents ?? 0),
      detail: `${statement?.aprobados.cantidad} ${t("statement.expensesCount")}`,
      tone: "success" as const,
    },
    {
      id: "pending",
      label: "statement.pendingTotal",
      value: eur(statement?.pendientes.total_cents ?? 0),
      detail: `${statement?.pendientes.cantidad} ${t("statement.expensesCount")}`,
      tone: "warning" as const,
    },
    {
      id: "voided",
      label: "statement.voidedTotal",
      value: eur(statement?.anulados.total_cents ?? 0),
      detail: `${statement?.anulados.cantidad} ${t("statement.expensesCount")}`,
      tone: "neutral" as const,
    },
  ];
  return (
    <section
      id="statement-component"
      className="flex flex-col gap-5 rounded-lg border border-hairline-soft p-5"
    >
      <div
        id="statement-component-header"
        className="flex flex-wrap items-start justify-between gap-3"
      >
        <div>
          <span className="font-serif text-2xl lg:text-lg">
            {t("statement.title")}
          </span>
          <p className="mt-1 font-mono text-xs text-steel">{tenantId}</p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-hairline-strong px-3 py-1.5 text-xs font-medium text-slate hover:text-ink"
        >
          {t("chat.backToOverview")}
        </button>
      </div>

      <div
        id="statement-component-time-info"
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex flex-col gap-1 text-sm text-slate">
          {t("statement.kind")}
          <select
            className={field}
            value={kind}
            onChange={(event) => setKind(event.target.value as PeriodKind)}
          >
            <option value="month">{t("statement.month")}</option>
            <option value="quarter">{t("statement.quarter")}</option>
          </select>
        </label>
        {kind === "month" ? (
          <label className="flex flex-col gap-1 text-sm text-slate">
            {t("statement.period")}
            <input
              type="month"
              className={field}
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm text-slate">
              {t("statement.quarterLabel")}
              <select
                className={field}
                value={quarter}
                onChange={(event) => setQuarter(Number(event.target.value))}
              >
                {[1, 2, 3, 4].map((value) => (
                  <option key={value} value={value}>
                    T{value}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-slate">
              {t("statement.year")}
              <input
                type="number"
                min={2000}
                max={2100}
                className={field}
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
              />
            </label>
          </>
        )}
      </div>

      {error && <p className="text-sm text-primary-deep">{error}</p>}
      {statement && (
        <>
          <p
            id="statement-component-time-infoSummary"
            className="text-sm text-steel"
          >
            {t("statement.range", {
              desde: statement.desde,
              hasta: statement.hasta,
            })}{" "}
            · {t("statement.onlyApproved")}
          </p>
          <hr />
          <div
            id="statement-component-cards_summary"
            className="flex flex-row justify-baseline gap-4"
          >
            {summaryCards.map((card) => (
              <CardInfo
                key={card.id}
                label={card.label}
                value={card.value}
                detail={card.detail}
                tone={card.tone}
              />
            ))}
          </div>
          <hr />
          <div className="flex gap-4 justify-start">
            <CardInfo
              key={t("statement.deductible")}
              label={t("statement.deductible")}
              value={eur(statement.aprobados.deducible_cents)}
              tone="none"
            />
            <CardInfo
              key={t("statement.noSupport")}
              label={t("statement.noSupport")}
              value={eur(statement.aprobados.sin_soporte_cents)}
              tone="none"
            />
          </div>
          {/* <div className={panel}>
              <p className="text-xs text-steel">{t("statement.deductible")}</p>
              <p className="mt-2 font-serif text-xl tabular-nums">
                {eur(statement.aprobados.deducible_cents)}
              </p>
            </div> */}
          {/* <div className={panel}>
            <p className="text-xs text-steel">{t("statement.noSupport")}</p>
            <p className="mt-2 font-serif text-xl tabular-nums">
              {eur(statement.aprobados.sin_soporte_cents)}
            </p>
          </div> */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className={panel}>
              <h4 className="text-sm font-medium">
                {t("statement.byCategory")}
              </h4>
              <ul className="mt-3 divide-y divide-hairline-soft text-sm">
                {statement.aprobados.por_categoria.map((category) => (
                  <li
                    key={category.categoria_id}
                    className="flex justify-between py-2"
                  >
                    <span>{category.nombre}</span>
                    <span className="tabular-nums">
                      {eur(category.total_cents)}
                    </span>
                  </li>
                ))}
                {statement.aprobados.por_categoria.length === 0 && (
                  <li className="py-2 text-steel">—</li>
                )}
              </ul>
            </div>
            <div className={panel}>
              <h4 className="text-sm font-medium">{t("statement.byRate")}</h4>
              <div className="soft-scroll mt-3 overflow-x-auto">
                <table className="min-w-[420px] w-full text-sm">
                  <thead className="text-left text-steel">
                    <tr>
                      <th className="py-2">{t("statement.rate")}</th>
                      <th className="py-2 text-right">{t("statement.base")}</th>
                      <th className="py-2 text-right">{t("statement.vat")}</th>
                      <th className="py-2 text-right">
                        {t("statement.total")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {statement.aprobados.por_tasa_btw.map((rate) => (
                      <tr
                        key={rate.tasa}
                        className="border-t border-hairline-soft"
                      >
                        <td className="py-2">{rate.tasa}%</td>
                        <td className="py-2 text-right tabular-nums">
                          {eur(rate.base_cents)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {eur(rate.btw_cents)}
                        </td>
                        <td className="py-2 text-right tabular-nums">
                          {eur(rate.total_cents)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
