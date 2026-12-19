import { useTranslation } from "react-i18next";
import type { AccountantExpenseAction, ClientRow } from "../types";

export interface AccountantDraftPatch {
  readonly suggested_client?: {
    tenant_id: string;
    display_name: string;
  };
  readonly pending_controls?: Partial<{
    client: boolean;
    vat: boolean;
    category: boolean;
  }>;
  readonly extracted: Partial<AccountantExpenseAction["extracted"]>;
}

function replaceClientText(input: string, tenantId: string): string {
  const clientTail =
    /\bpara(?:\s+(?:cliente|client|klant))?(?:[-\s][a-z0-9-]*)?\s*$/i;
  return clientTail.test(input)
    ? input.replace(clientTail, `para ${tenantId}`)
    : `${input.trim()} para ${tenantId}`;
}

function replaceVatText(input: string, rate: number): string {
  const vatTail =
    /\b(?:iva|btw|vat)(?:\s+(?:del|de|al|un|una))?(?:\s+\d{1,2}\s*%?)?\s*$/i;
  return vatTail.test(input)
    ? input.replace(vatTail, `IVA del ${rate}%`)
    : `${input.trim()} con IVA del ${rate}%`;
}

export function AccountantDraftControls({
  action,
  clients,
  onPatch,
  onInputUpdate,
  input,
}: Readonly<{
  action: AccountantExpenseAction;
  clients: readonly ClientRow[];
  onPatch: (patch: AccountantDraftPatch) => void;
  onInputUpdate: (value: string) => void;
  input: string;
}>) {
  const { t } = useTranslation();
  const selectedClient = action.suggested_client?.tenant_id ?? "";
  const controls = action.pending_controls ?? {
    client: false,
    vat: false,
    category: false,
  };

  if (!controls.client && !controls.vat) return null;

  return (
    <div className="rounded-lg border border-beige-deep bg-cream-light p-3">
      <p className="mb-2 text-xs font-medium text-slate">
        {t("chat.draftControls")}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {controls.client && (
          <label className="flex flex-col gap-1 text-xs text-slate">
            {t("clients.displayName")}
            <select
              value={selectedClient}
              onChange={(event) => {
                const client = clients.find(
                  (candidate) => candidate.tenant_id === event.target.value,
                );
                if (client) {
                  onPatch({
                    suggested_client: {
                      tenant_id: client.tenant_id,
                      display_name: client.display_name,
                    },
                    extracted: {},
                    pending_controls: { client: false },
                  });
                  onInputUpdate(replaceClientText(input, client.tenant_id));
                }
              }}
              className="h-9 rounded-lg border border-hairline-strong bg-canvas px-2 text-sm"
            >
              <option value="" />
              {clients.map((client) => (
                <option key={client.tenant_id} value={client.tenant_id}>
                  {client.display_name}
                </option>
              ))}
            </select>
          </label>
        )}
        {controls.vat && (
          <label className="flex flex-col gap-1 text-xs text-slate">
            {t("expenses.vat")}
            <select
              value={action.extracted.tasa_btw ?? ""}
              onChange={(event) => {
                const rate = Number(event.target.value) as 0 | 9 | 21;
                onPatch({
                  extracted: { tasa_btw: rate },
                  pending_controls: { vat: false },
                });
                onInputUpdate(replaceVatText(input, rate));
              }}
              className="h-9 rounded-lg border border-hairline-strong bg-canvas px-2 text-sm"
            >
              <option value="" />
              <option value={0}>0%</option>
              <option value={9}>9%</option>
              <option value={21}>21%</option>
            </select>
          </label>
        )}
      </div>
    </div>
  );
}
