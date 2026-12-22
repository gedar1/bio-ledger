import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChatPanel, ViewPanel } from "@/components";
import { ExpensesPage } from "./ExpensesPage";
import { StatementPage } from "../StatementPage";
import type { ChatView } from "@/types";

type ClientPanel = "chat" | "expenses" | "statement";

export function ClientAssistantPage({
  token,
}: Readonly<{ token: string }>) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<ClientPanel>("chat");
  const [view, setView] = useState<ChatView | null>(null);

  const panelContent =
    panel === "expenses" ? (
      <ExpensesPage token={token} />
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
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-3xl">{t("chat.title")}</h2>
        <div className="flex gap-2 rounded-lg border border-hairline-soft p-1">
          {([
            ["chat", t("nav.chat")],
            ["expenses", t("nav.expenses")],
            ["statement", t("nav.statement")],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPanel(value)}
              className={`rounded-md px-3 py-2 text-sm ${
                panel === value
                  ? "bg-ink text-canvas"
                  : "text-slate hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid min-h-0 gap-6 lg:h-[calc(100vh-14rem)] lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
        <section className="min-h-0 min-w-0 overflow-auto">
          {panelContent}
        </section>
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
