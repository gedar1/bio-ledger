import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChatPanel,
  ClientSummaryPanel,
  ClientWorkspaceHeader,
  ViewPanel,
} from "@/components";
import { ExpensesPage } from "./ExpensesPage";
import { StatementPage } from "../StatementPage";
import type { ChatView } from "@/types";

type ClientPanel = "chat" | "expenses" | "statement";

export function ClientAssistantPage({ token }: Readonly<{ token: string }>) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<ClientPanel>("statement");
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [view, setView] = useState<ChatView | null>(null);

  const panelContent =
    panel === "expenses" ? (
      <ExpensesPage token={token} showForm={showExpenseForm} hideTitle />
    ) : panel === "statement" ? (
      <StatementPage role="client" token={token} />
    ) : view ? (
      <ViewPanel view={view} />
    ) : (
      <div className="flex min-h-[24rem] items-center justify-center rounded-lg border border-dashed border-hairline-strong p-6 text-center text-sm text-steel">
        {t("chat.emptyView")}
      </div>
    );

  return (
    <section className="flex w-full max-w-none flex-col gap-5">
      <div className="grid min-h-0 gap-6 lg:h-[calc(100vh-14rem)] lg:grid-cols-[minmax(280px,1fr)_minmax(340px,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_380px]">
        <div className="flex min-h-0 flex-col gap-4 xl:contents">
          <ClientSummaryPanel token={token} />
          <section
            id={`client-assistant-page-${panel === "chat" ? view?.type : panel}`}
            className="min-h-0 min-w-0 overflow-auto"
          >
            <div className="sticky top-0 z-20 bg-canvas pb-3">
              <ClientWorkspaceHeader
                token={token}
                panel={panel}
                showExpenseForm={showExpenseForm}
                onPanelChange={(nextPanel) => {
                  setView(null);
                  if (nextPanel !== "expenses") setShowExpenseForm(false);
                  setPanel(nextPanel);
                }}
                onToggleExpenseForm={() =>
                  setShowExpenseForm((value) => !value)
                }
              />
            </div>
            {panelContent}
          </section>
        </div>
        <div className="h-full min-h-0 min-w-0">
          <ChatPanel
            token={token}
            onView={(nextView) => {
              setView(nextView);
              setPanel("chat");
            }}
          />
        </div>
      </div>
    </section>
  );
}
