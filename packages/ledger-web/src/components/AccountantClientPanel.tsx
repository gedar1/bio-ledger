import { useTranslation } from "react-i18next";
import type { ClientRow } from "../types";

export function AccountantClientPanel({
  clients,
  selectedClientId,
  onSelect,
  onBack,
}: Readonly<{
  clients: readonly ClientRow[];
  selectedClientId: string | null;
  onSelect: (tenantId: string) => void;
  onBack: () => void;
}>) {
  const { t } = useTranslation();

  return (
    <aside className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto rounded-lg border border-hairline-soft p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-serif text-2xl">{t("clients.title")}</h3>
        {selectedClientId && (
          <button
            type="button"
            onClick={onBack}
            className="text-xs text-steel hover:text-ink"
          >
            {t("review.back")}
          </button>
        )}
      </div>
      {clients.length === 0 ? (
        <p className="text-sm text-steel">{t("clients.empty")}</p>
      ) : (
        <div className="flex flex-col gap-2 overflow-y-auto">
          {clients.map((client) => {
            const selected = client.tenant_id === selectedClientId;
            return (
              <button
                key={client.tenant_id}
                type="button"
                onClick={() => onSelect(client.tenant_id)}
                className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                  selected
                    ? "border-primary bg-cream text-ink"
                    : "border-hairline-soft hover:border-primary hover:bg-cream"
                }`}
              >
                <span className="block font-medium">{client.display_name}</span>
                <span className="mt-1 block font-mono text-xs text-steel">
                  {client.tenant_id}
                </span>
                <span className="mt-2 block text-xs text-steel">
                  {client.status}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </aside>
  );
}
