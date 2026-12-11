import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../../api";
import { AccountantExpenseCapture, ChatPanel, ViewPanel } from "@/components";
import type {
  AccountantExpenseAction,
  ChatView,
  ClientRow,
  ClientsData,
} from "@/types";

/** Asistente del contador y captura guiada de un gasto desde el chat. */
export const AccountantChatPage = ({ token }: Readonly<{ token: string }>) => {
  const { t } = useTranslation();
  const [view, setView] = useState<ChatView | null>(null);
  const [action, setAction] = useState<AccountantExpenseAction | null>(null);
  const [assistantNotice, setAssistantNotice] = useState<string | null>(null);
  const [clients, setClients] = useState<ClientRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void apiPost<ClientsData>("accountant/clients", {}, token)
      .then((data) => {
        if (!cancelled) setClients(data.clients);
      })
      .catch(() => {
        // El chat sigue disponible; el formulario exige una lista autenticada de clientes.
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="flex flex-col gap-6">
      <h2 className="font-serif text-3xl">{t("nav.chat")}</h2>
      <div className="grid gap-6 lg:h-[50vh] lg:grid-cols-2">
        <ChatPanel
          token={token}
          onView={setView}
          onAction={(nextAction) => {
            setAction(nextAction);
            setAssistantNotice(null);
          }}
          assistantNotice={assistantNotice}
          endpoint="accountant/chat"
        />
        <ViewPanel view={view} />
      </div>
      {action && clients.length > 0 && (
        <AccountantExpenseCapture
          key={`${action.status}:${action.suggested_client?.tenant_id ?? ""}:${action.extracted.importe_cents ?? ""}:${action.extracted.fecha ?? ""}:${action.extracted.tasa_btw ?? ""}`}
          token={token}
          action={action}
          clients={clients}
          onCreated={(message) => {
            setAction(null);
            setAssistantNotice(message);
          }}
        />
      )}
    </div>
  );
};
