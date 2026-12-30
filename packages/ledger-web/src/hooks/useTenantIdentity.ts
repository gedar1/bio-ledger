import { useCallback, useEffect, useState } from "react";
import { apiPost } from "../api";
import { getOrLoad, resourceKey, sessionScope } from "../cache/resourceCache";

export interface TenantIdentity {
  tenant_id: string;
  display_name?: string;
  role?: string;
  profile?: string;
}

export function useTenantIdentity(token: string) {
  const [identity, setIdentity] = useState<TenantIdentity | null>(null);
  const scope = sessionScope("client", token);
  const key = resourceKey(scope, "tenant/auth/me");

  const reload = useCallback(async () => {
    try {
      const data = await getOrLoad(key, () => apiPost<TenantIdentity>("tenant/auth/me", {}, token), 5 * 60 * 1000);
      setIdentity(data);
    } catch {
      setIdentity(null);
    }
  }, [key, token]);

  useEffect(() => { void reload(); }, [reload]);
  return { identity, reload };
}
