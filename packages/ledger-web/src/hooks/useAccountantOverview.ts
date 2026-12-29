import { useCallback, useState } from "react";
import { apiPost } from "../api";
import type { AccountantClientOverview, AccountantOverview } from "../types";

export function useAccountantOverview(token: string) {
  const [overview, setOverview] = useState<AccountantOverview | null>(null);
  const [clientOverview, setClientOverview] =
    useState<AccountantClientOverview | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiPost<{ overview: AccountantOverview }>(
        "accountant/overview",
        {},
        token,
      );
      setOverview(data.overview);
    } catch {
      setOverview(null);
    }
  }, [token]);

  const loadClientOverview = useCallback(
    async (tenantId: string | null) => {
      if (!tenantId) {
        setClientOverview(null);
        return;
      }
      try {
        const data = await apiPost<{ overview: AccountantClientOverview }>(
          "accountant/client-overview",
          { tenant_id: tenantId },
          token,
        );
        setClientOverview(data.overview);
      } catch {
        setClientOverview(null);
      }
    },
    [token],
  );

  return {
    overview,
    setOverview,
    clientOverview,
    setClientOverview,
    loadOverview,
    loadClientOverview,
  };
}
