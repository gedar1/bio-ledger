import { useTranslation } from "react-i18next";
import type { ClientRow } from "../types";
import eye_primary from "@/assets/icons/eye_primary.svg";
import eye_off_primary from "@/assets/icons/eye_off_primary.svg";
import circle_chevron_left from "@/assets/icons/circle_chevron_left.svg";
import circle_chevron_right from "@/assets/icons/circle_chevron_right.svg";

export function AccountantClientPanel({
  clients,
  selectedClientId,
  onSelect,
  onBack,
  collapsed,
  onToggleCollapse,
}: Readonly<{
  clients: readonly ClientRow[];
  selectedClientId: string | null;
  onSelect: (tenantId: string) => void;
  onBack: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}>) {
  const { t } = useTranslation();

  if (collapsed) {
    return (
      <aside
        id="aside-clients-accountant"
        className="flex h-full min-h-0 items-start justify-center rounded-lg border border-hairline-soft p-2"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Mostrar clientes"
          title="Mostrar clientes"
          className=""
        >
          <img
            alt="circle_chevron_right"
            src={circle_chevron_right}
            className="h-7 w-7"
            aria-hidden="true"
          />
        </button>
      </aside>
    );
  }

  return (
    <aside
      id="aside-clients-accountant"
      className="max-width: 400px; relative flex h-full min-h-0 flex-col gap-4 overflow-y-auto rounded-lg border border-hairline-soft p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-serif text-2xl lg:text-lg">
            {t("clients.title")}
          </h3>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Ocultar clientes"
            title="Ocultar clientes"
            className="absolute top-4 right-2"
          >
            <img
              alt="circle_chevron_left"
              src={circle_chevron_left}
              className="h-7 w-7"
              aria-hidden="true"
            />
          </button>
        </div>
        {selectedClientId && (
          <button
            type="button"
            onClick={onBack}
            className="text-xs text-steel hover:text-ink pr-8"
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
              <div
                key={client.tenant_id}
                className={`rounded-lg flex flex-row items-center justify-between border px-3 py-2 text-left text-sm transition-colors ${
                  selected
                    ? "border-primary bg-cream text-ink"
                    : "border-hairline-soft hover:border-primary hover:bg-cream"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(client.tenant_id)}
                  className="flex flex-row items-center justify-between"
                >
                  <div className="flex items-center justify-center gap-2">
                    <span className="block font-medium">
                      {client.display_name}
                    </span>
                    <span className="mt-1 block font-mono text-xs text-steel">
                      {client.tenant_id}
                    </span>
                  </div>
                </button>
                <div className="flex flex-row items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(client.tenant_id)}
                    aria-label={`Ver información de ${client.display_name}`}
                    className=" p-1 h "
                  >
                    <img
                      src={selected ? eye_primary : eye_off_primary}
                      alt=""
                      aria-hidden="true"
                      className="h-5 w-5"
                    />
                  </button>
                  <span
                    className={` flex items-center text-lg ${
                      client.status.toLowerCase() === "active"
                        ? "text-green-600"
                        : "text-steel"
                    }`}
                  >
                    ●
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
