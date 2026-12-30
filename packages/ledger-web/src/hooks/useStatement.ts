import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost, ApiRequestError } from "../api";
import type { PeriodKind } from "../types";
import { periodFrom } from "../shared";
import { getOrLoad, resourceKey, sessionScope } from "../cache/resourceCache";

export interface StatementData {
  periodo: string;
  desde: string;
  hasta: string;
  saldo_inicial_cents: number;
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

export function useStatement({
  role,
  token,
  tenantId,
}: Readonly<{
  role: "accountant" | "client";
  token: string;
  tenantId?: string;
}>) {
  const { t } = useTranslation();
  const now = new Date();
  const [kind, setKind] = useState<PeriodKind>("month");
  const [month, setMonth] = useState(now.toISOString().slice(0, 7));
  const [quarter, setQuarter] = useState(Math.floor(now.getMonth() / 3) + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statement, setStatement] = useState<StatementData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const scope = sessionScope(role, token, tenantId);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const periodo = periodFrom(kind, month, quarter, year);
    const statementKey = resourceKey(
      scope,
      role === "accountant"
        ? "ledger/accountant/statement"
        : "ledger/statement",
      role === "accountant" ? { tenantId, periodo } : { periodo },
    );
    try {
      const data = await getOrLoad(
        statementKey,
        () =>
          apiPost<{ statement: StatementData }>(
            role === "accountant"
              ? "ledger/accountant/statement"
              : "ledger/statement",
            role === "accountant"
              ? { tenant_id: tenantId, periodo }
              : { periodo },
            token,
          ),
        5 * 60 * 1000,
      );
      setStatement(data.statement);
    } catch (cause) {
      setStatement(null);
      setError(
        cause instanceof ApiRequestError && cause.info.status === 422
          ? t("statement.invalidPeriod")
          : t("errors.generic"),
      );
    } finally {
      setLoading(false);
    }
  }, [kind, month, quarter, year, role, scope, tenantId, token, t]);

  useEffect(() => {
    void load();
  }, [load]);

  return {
    kind,
    setKind,
    month,
    setMonth,
    quarter,
    setQuarter,
    year,
    setYear,
    statement,
    error,
    loading,
    period: periodFrom(kind, month, quarter, year),
    reload: load,
  };
}
