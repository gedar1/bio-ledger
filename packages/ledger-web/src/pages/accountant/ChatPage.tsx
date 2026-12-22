import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiPost } from "../../api";
import {
  AccountantApprovedPanel,
  AccountantClientContext,
  AccountantClientPanel,
  AccountantDraftControls,
  AccountantExpenseCapture,
  AccountantOverviewPanel,
  AccountantPendingPanel,
  AccountantStatementPanel,
  ChatPanel,
  ViewPanel,
} from "@/components";
import type { AccountantDraftPatch } from "@/components";
import type {
  AccountantClientOverview,
  AccountantExpenseAction,
  AccountantOverview,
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
  const leftControls = left.pending_controls ?? {
    client: false,
    vat: false,
    category: false,
  };
  const rightControls = right.pending_controls ?? {
    client: false,
    vat: false,
    category: false,
  };
  return (
    left.status === right.status &&
    left.suggested_client?.tenant_id === right.suggested_client?.tenant_id &&
    left.extracted.importe_cents === right.extracted.importe_cents &&
    left.extracted.fecha === right.extracted.fecha &&
    left.extracted.tasa_btw === right.extracted.tasa_btw &&
    left.extracted.categoria_id === right.extracted.categoria_id &&
    leftControls.client === rightControls.client &&
    leftControls.vat === rightControls.vat &&
    leftControls.category === rightControls.category
  );
}

function mergeExpenseAction(
  previous: AccountantExpenseAction | null,
  next: AccountantExpenseAction | null,
): AccountantExpenseAction | null {
  if (!previous || !next) return next;
  if (
    previous.status !== next.status ||
    previous.suggested_client?.tenant_id !== next.suggested_client?.tenant_id
  ) {
    return next;
  }
  return {
    ...next,
    pending_controls: {
      ...(previous.pending_controls ?? {
        client: false,
        vat: false,
        category: false,
      }),
      ...(next.pending_controls ?? {}),
    },
    extracted: {
      ...previous.extracted,
      ...next.extracted,
      confidence: {
        ...previous.extracted.confidence,
        ...next.extracted.confidence,
      },
    },
  };
}

function applyDraftPatch(
  action: AccountantExpenseAction | null,
  patch: AccountantDraftPatch,
): AccountantExpenseAction | null {
  if (!action) return action;
  return {
    ...action,
    ...(patch.suggested_client
      ? {
          suggested_client: patch.suggested_client,
          status: "form_ready" as const,
        }
      : {}),
    pending_controls: {
      ...(action.pending_controls ?? {
        client: false,
        vat: false,
        category: false,
      }),
      ...(patch.pending_controls ?? {}),
    },
    extracted: {
      ...action.extracted,
      ...patch.extracted,
      confidence: {
        ...action.extracted.confidence,
        ...patch.extracted.confidence,
      },
    },
  };
}

/** Workspace del contador: clientes, resumen, resultados estructurados y chat. */
export const AccountantChatPage = ({ token }: Readonly<{ token: string }>) => {
  const [view, setView] = useState<ChatView | null>(null);
  const [showPendingExpenses, setShowPendingExpenses] = useState(false);
  const [showStatement, setShowStatement] = useState(false);
  const [showApprovedExpenses, setShowApprovedExpenses] = useState(false);
  const [pendingWithoutSupport, setPendingWithoutSupport] = useState(false);
  const [hasChatOutput, setHasChatOutput] = useState(false);
  const [action, setAction] = useState<AccountantExpenseAction | null>(null);
  const [assistantNotice, setAssistantNotice] = useState<string | null>(null);
  const [clearInputSignal, setClearInputSignal] = useState(0);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [clientsPanelCollapsed, setClientsPanelCollapsed] = useState(false);
  const [chatPanelCollapsed, setChatPanelCollapsed] = useState(false);
  const [overview, setOverview] = useState<AccountantOverview | null>(null);
  const [clientOverview, setClientOverview] =
    useState<AccountantClientOverview | null>(null);
  const [draftCategories, setDraftCategories] = useState<Category[]>([]);
  const draftOverridesRef = useRef<AccountantDraftPatch | null>(null);
  const draftBody = useMemo(
    () => ({
      categories: draftCategories.map(({ id, nombre }) => ({ id, nombre })),
    }),
    [draftCategories],
  );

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

  const handleSelectClient = useCallback((tenantId: string) => {
    setSelectedClientId(tenantId);
    setClientsPanelCollapsed(true);
    setShowPendingExpenses(false);
    setShowStatement(true);
    setShowApprovedExpenses(false);
    setPendingWithoutSupport(false);
    setView(null);
    setHasChatOutput(false);
    setAction(null);
    draftOverridesRef.current = null;
    setAssistantNotice(null);
  }, []);

  const handleAction = useCallback(
    (nextAction: AccountantExpenseAction | null) => {
      draftOverridesRef.current = null;
      setShowPendingExpenses(false);
      setShowStatement(false);
      setShowApprovedExpenses(false);
      setAction((previous) =>
        sameExpenseAction(previous, nextAction) ? previous : nextAction,
      );
      if (nextAction) {
        setView(null);
        setHasChatOutput(true);
        setClientOverview(null);
      }
      setDraftCategories([]);
      setAssistantNotice(null);
    },
    [],
  );

  const handleDraft = useCallback(
    (nextAction: AccountantExpenseAction | null) => {
      if (!nextAction) draftOverridesRef.current = null;
      setShowPendingExpenses(false);
      setShowStatement(false);
      setAction((previous) => {
        const merged = mergeExpenseAction(previous, nextAction);
        return draftOverridesRef.current
          ? applyDraftPatch(merged, draftOverridesRef.current)
          : merged;
      });
      if (nextAction) {
        setView(null);
        setHasChatOutput(true);
        setClientOverview(null);
      }
      if (!nextAction) setDraftCategories([]);
      setAssistantNotice(null);
    },
    [],
  );

  const handleDraftPatch = useCallback((patch: AccountantDraftPatch) => {
    const previous = draftOverridesRef.current;
    draftOverridesRef.current = {
      suggested_client: patch.suggested_client ?? previous?.suggested_client,
      pending_controls: {
        ...(previous?.pending_controls ?? {}),
        ...(patch.pending_controls ?? {}),
      },
      extracted: {
        ...(previous?.extracted ?? {}),
        ...patch.extracted,
      },
    };
    setAction((current) => applyDraftPatch(current, patch));
  }, []);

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
        // El workspace sigue disponible aunque la lista no pueda cargarse.
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadClientOverview(selectedClientId);
  }, [loadClientOverview, selectedClientId]);

  const centerContent = showApprovedExpenses ? (
    <AccountantApprovedPanel
      token={token}
      tenantId={selectedClientId}
      onBack={() => {
        setShowApprovedExpenses(false);
        setHasChatOutput(false);
      }}
    />
  ) : showStatement && selectedClientId ? (
    <AccountantStatementPanel
      token={token}
      tenantId={selectedClientId}
      onBack={() => {
        setShowStatement(false);
        setHasChatOutput(false);
      }}
    />
  ) : showPendingExpenses ? (
    <AccountantPendingPanel
      token={token}
      tenantId={selectedClientId}
      withoutSupportOnly={pendingWithoutSupport}
      onBack={() => {
        setShowPendingExpenses(false);
        setShowStatement(false);
        setPendingWithoutSupport(false);
        setHasChatOutput(false);
      }}
      onChanged={() => {
        void loadOverview();
        void loadClientOverview(selectedClientId);
      }}
    />
  ) : view ? (
    <ViewPanel view={view} />
  ) : action && clients.length > 0 ? (
    <AccountantExpenseCapture
      key={`${action.status}:${action.suggested_client?.tenant_id ?? ""}`}
      token={token}
      action={action}
      clients={clients}
      onCategoriesLoaded={handleCategoriesLoaded}
      onCreated={(message) => {
        draftOverridesRef.current = null;
        setAction(null);
        setHasChatOutput(false);
        setAssistantNotice(message);
        setClearInputSignal((value) => value + 1);
        void loadOverview();
        void loadClientOverview(selectedClientId);
      }}
    />
  ) : hasChatOutput ? (
    <div className="min-h-[16rem] rounded-lg border border-dashed border-hairline-strong" />
  ) : (
    <AccountantOverviewPanel
      overview={overview}
      clientOverview={clientOverview}
      onPendingClick={() => {
        setPendingWithoutSupport(false);
        setShowStatement(false);
        setShowApprovedExpenses(false);
        setShowPendingExpenses(true);
        setView(null);
        setHasChatOutput(true);
        setAction(null);
        setClientOverview(null);
      }}
      onWithoutSupportClick={() => {
        setPendingWithoutSupport(true);
        setShowStatement(false);
        setShowApprovedExpenses(false);
        setShowPendingExpenses(true);
        setView(null);
        setHasChatOutput(true);
        setAction(null);
        setClientOverview(null);
      }}
      onApprovedClick={() => {
        setShowApprovedExpenses(true);
        setShowStatement(false);
        setShowPendingExpenses(false);
        setView(null);
        setHasChatOutput(true);
        setAction(null);
        setClientOverview(null);
      }}
    />
  );

  return (
    <div id="main-page-accountant" className="flex flex-col gap-6">
      {/* <h2 className="font-serif text-3xl">{t("nav.chat")}</h2> */}
      <div
        className={`grid min-h-0 gap-6 lg:h-[calc(100vh-12rem)] ${
          clientsPanelCollapsed && chatPanelCollapsed
            ? "lg:grid-cols-[56px_minmax(0,1.7fr)_56px]"
            : clientsPanelCollapsed
              ? "lg:grid-cols-[56px_minmax(0,1.35fr)_minmax(280px,1fr)]"
              : chatPanelCollapsed
                ? "lg:grid-cols-[minmax(200px,1fr)_minmax(0,1.7fr)_56px]"
                : "lg:grid-cols-[minmax(200px,1fr)_minmax(0,1.35fr)_minmax(280px,1fr)]"
        } lg:items-stretch`}
      >
        <AccountantClientPanel
          clients={clients}
          selectedClientId={selectedClientId}
          onSelect={handleSelectClient}
          collapsed={clientsPanelCollapsed}
          onToggleCollapse={() => setClientsPanelCollapsed((value) => !value)}
          onBack={() => {
            setSelectedClientId(null);
            setClientsPanelCollapsed(false);
            setShowPendingExpenses(false);
            setShowStatement(false);
            setShowApprovedExpenses(false);
            setClientOverview(null);
            setHasChatOutput(false);
          }}
        />
        <section
          id={`accountant-panel-info-${selectedClientId ?? "general"}`}
          className="min-h-0 min-w-0 overflow-auto flex flex-col  "
        >
          {selectedClientId && clientOverview && (
            <div className="sticky top-0 z-30 bg-canvas ">
              <AccountantClientContext
                overview={clientOverview}
                onPendingClick={() => {
                  setPendingWithoutSupport(false);
                  setShowStatement(false);
                  setShowApprovedExpenses(false);
                  setShowPendingExpenses(true);
                  setHasChatOutput(true);
                  setView(null);
                  setAction(null);
                }}
                onWithoutSupportClick={() => {
                  setPendingWithoutSupport(true);
                  setShowStatement(false);
                  setShowApprovedExpenses(false);
                  setShowPendingExpenses(true);
                  setHasChatOutput(true);
                  setView(null);
                  setAction(null);
                }}
                onApprovedClick={() => {
                  setShowApprovedExpenses(true);
                  setShowStatement(false);
                  setShowPendingExpenses(false);
                  setHasChatOutput(true);
                  setView(null);
                  setAction(null);
                }}
                onStatementClick={() => {
                  setShowStatement(true);
                  setShowApprovedExpenses(false);
                  setShowPendingExpenses(false);
                  setView(null);
                  setAction(null);
                  setHasChatOutput(true);
                }}
              />
            </div>
          )}
          {centerContent}
        </section>
        <div id="chat-accountant" className="relative h-full min-h-0 min-w-0">
          <ChatPanel
            token={token}
            onView={(nextView) => {
              setShowPendingExpenses(false);
              setShowStatement(false);
              setShowApprovedExpenses(false);
              setView(nextView);
              setHasChatOutput(true);
              setClientOverview(null);
            }}
            onAction={handleAction}
            assistantNotice={assistantNotice}
            draftEndpoint="accountant/expense-draft"
            onDraft={handleDraft}
            draftBody={draftBody}
            draftControls={(input, setInput) =>
              action ? (
                <AccountantDraftControls
                  action={action}
                  clients={clients}
                  onPatch={handleDraftPatch}
                  onInputUpdate={setInput}
                  input={input}
                />
              ) : null
            }
            extraBody={draftBody}
            clearInputSignal={clearInputSignal}
            endpoint="accountant/chat"
            collapsed={chatPanelCollapsed}
            onToggleCollapse={() => setChatPanelCollapsed((value) => !value)}
          />
        </div>
      </div>
    </div>
  );
};
