import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../api";
import {
  getOrLoad,
  invalidateScope,
  resourceKey,
  sessionScope,
} from "../cache/resourceCache";
import type { ClientRow, ClientsData, CreatedClient } from "../types";

export function useAccountantClients(token: string) {
  const { t } = useTranslation();
  const [clients, setClients] = useState<ClientRow[] | null>(null);
  const [created, setCreated] = useState<CreatedClient | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scope = sessionScope("accountant", token);
  const clientsKey = resourceKey(scope, "accountant/clients");
  const reload = useCallback(async () => {
    try {
      const data = await getOrLoad(clientsKey, () =>
        apiPost<ClientsData>("accountant/clients", {}, token),
      );
      setClients(data.clients);
    } catch {
      setError(t("errors.generic"));
    }
  }, [token, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const resetPassword = useCallback(
    async (clientId: string) => {
      setError(null);
      try {
        const data = await apiPost<CreatedClient>(
          "accountant/tenants/reset-password",
          { tenant_id: clientId },
          token,
        );
        setCreated(data);
        await reload();
      } catch {
        setError(t("errors.generic"));
      }
    },
    [reload, t, token],
  );

  const createClient = useCallback(
    async (tenantId: string, displayName: string) => {
      setError(null);
      const data = await apiPost<CreatedClient>(
        "accountant/tenants",
        { tenant_id: tenantId.trim(), display_name: displayName.trim() },
        token,
      );
      setCreated(data);
      invalidateScope(scope);
      await reload();
      return data;
    },
    [reload, token],
  );

  return { clients, created, error, reload, resetPassword, createClient };
}
