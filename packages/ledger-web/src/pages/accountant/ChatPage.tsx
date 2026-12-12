import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../../api";
import { AccountantExpenseCapture, ChatPanel, ViewPanel } from "@/components";
import type {
  AccountantExpenseAction,
  Category,
  ChatView,
  ClientRow,
  ClientsData,
} from "@/types";

function sameExpenseAction(
  left: AccountantExpenseAction | null,
  right: AccountantExpenseAction | null,
): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  return (
    left.status === right.status &&
    left.suggested_client?.tenant_id === right.suggested_client?.tenant_id &&
    left.extracted.importe_cents === right.extracted.importe_cents &&
    left.extracted.fecha === right.extracted.fecha &&
    left.extracted.tasa_btw === right.extracted.tasa_btw &&
    left.extracted.categoria_id === right.extracted.categoria_id &&
    left.extracted.concepto === right.extracted.concepto
  );
}

/** Asistente del contador y captura guiada de un gasto desde el chat. */
export const AccountantChatPage = ({ token }: Readonly<{ token: string }>) => {
  const { t } = useTranslation();
  const [view, setView] = useState<ChatView | null>(null);
  const [action, setAction] = useState<AccountantExpenseAction | null>(null);
  const [assistantNotice, setAssistantNotice] = useState<string | null>(null);
  const [clearInputSignal, setClearInputSignal] = useState(0);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [draftCategories, setDraftCategories] = useState<Category[]>([]);
  const draftBody = useMemo(
    () => ({
      categories: draftCategories.map(({ id, nombre }) => ({ id, nombre })),
    }),
    [draftCategories],
  );

  const handleAction = useCallback(
    (nextAction: AccountantExpenseAction | null) => {
      setAction((previous) =>
        sameExpenseAction(previous, nextAction) ? previous : nextAction,
      );
      setDraftCategories([]);
      setAssistantNotice(null);
    },
    [],
  );

  const handleDraft = useCallback(
    (nextAction: AccountantExpenseAction | null) => {
      setAction((previous) =>
        sameExpenseAction(previous, nextAction) ? previous : nextAction,
      );
      if (!nextAction) setDraftCategories([]);
      setAssistantNotice(null);
    },
    [],
  );

  const handleCategoriesLoaded = useCallback(
    (categories: readonly Category[]) => {
      setDraftCategories((previous) => {
        if (
          previous.length === categories.length &&
          previous.every(
            (category, index) =>
              category.id === categories[index]?.id &&
              category.nombre === categories[index]?.nombre,
          )
        ) {
          return previous;
        }
        return [...categories];
      });
    },
    [],
  );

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
          onAction={handleAction}
          assistantNotice={assistantNotice}
          draftEndpoint="accountant/expense-draft"
          onDraft={handleDraft}
          draftBody={draftBody}
          extraBody={draftBody}
          clearInputSignal={clearInputSignal}
          endpoint="accountant/chat"
        />
        <ViewPanel view={view} />
      </div>
      {action && clients.length > 0 && (
        <AccountantExpenseCapture
          key={`${action.status}:${action.suggested_client?.tenant_id ?? ""}`}
          token={token}
          action={action}
          clients={clients}
          onCategoriesLoaded={handleCategoriesLoaded}
          onCreated={(message) => {
            setAction(null);
            setAssistantNotice(message);
            setClearInputSignal((value) => value + 1);
          }}
        />
      )}
    </div>
  );
};
