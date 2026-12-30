interface CacheEntry<T> {
  data: T;
  storedAt: number;
}

const entries = new Map<string, CacheEntry<unknown>>();
const pending = new Map<string, Promise<unknown>>();
const sessionScopes = new Map<string, string>();
const DEFAULT_TTL_MS = 30_000;

function stableParams(params: Record<string, unknown>): string {
  return JSON.stringify(
    Object.keys(params)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = params[key];
        return result;
      }, {}),
  );
}

export function sessionScope(
  role: "client" | "accountant",
  token: string,
  tenantId?: string,
): string {
  const raw = `${role}:${tenantId ?? "*"}:${token}`;
  let scope = sessionScopes.get(raw);
  if (!scope) {
    scope = `${role}:${tenantId ?? "*"}:${Math.random().toString(36).slice(2)}`;
    sessionScopes.set(raw, scope);
  }
  return scope;
}

export function resourceKey(
  scope: string,
  route: string,
  params: Record<string, unknown> = {},
): string {
  return `${scope}:${route}:${stableParams(params)}`;
}

export async function getOrLoad<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
): Promise<T> {
  const cached = entries.get(key) as CacheEntry<T> | undefined;
  if (cached && Date.now() - cached.storedAt < ttlMs) return cached.data;

  const existing = pending.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const request = loader()
    .then((data) => {
      entries.set(key, { data, storedAt: Date.now() });
      pending.delete(key);
      return data;
    })
    .catch((error) => {
      pending.delete(key);
      throw error;
    });
  pending.set(key, request);
  return request;
}

export function invalidateResource(key: string): void {
  entries.delete(key);
}

export function invalidateScope(scope: string): void {
  const prefix = `${scope}:`;
  for (const key of entries.keys()) {
    if (key.startsWith(prefix)) entries.delete(key);
  }
}

export function clearResourceCache(): void {
  entries.clear();
  pending.clear();
  sessionScopes.clear();
}
