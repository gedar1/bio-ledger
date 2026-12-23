import React, { useEffect, useRef, useState, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { apiPost } from "../../api";
import type {
  AccountantExpenseAction,
  ChatMessage,
  ChatPanelProps,
  ChatView,
} from "@/types";
import { Alert } from "@/shared/components";

import { BloubAttentif } from "./spinners";
import pulseRing from "../../assets/svg_spiners/svg-spinners/svg-spinners-pulse-2.svg";

/**
 * Chat del cliente con el asistente del producto. Adaptado de ExecutionChat del dashboard:
 * mismo envío a POST /api/chat, mismo bloqueo mientras responde, reintento tras error,
 * desplazamiento automático y cancelación si la pantalla se desmonta.
 */
export const ChatPanel: React.FC<ChatPanelProps> = ({
  token,
  onView,
  onAction,
  assistantNotice,
  draftEndpoint,
  onDraft,
  clearInputSignal,
  draftBody,
  draftControls,
  endpoint = "chat",
  extraBody,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeViewMessageId, setActiveViewMessageId] = useState<string | null>(
    null,
  );
  const cancelledRef = useRef(false);
  const draftRequestRef = useRef(0);
  const lastDraftKeyRef = useRef<string | null>(null);
  const emptyDraftNotifiedRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef(new Map<string, HTMLDivElement>());
  const failedMessage = messages.find((m) => m.failed);
  const visualMessages = messages.filter((message) => message.view);

  // Al salir de la pantalla no se aplican respuestas que lleguen después.
  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  useEffect(() => {
    setInput("");
  }, [clearInputSignal]);

  useEffect(() => {
    if (!assistantNotice || cancelledRef.current) return;
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "assistant", text: assistantNotice },
    ]);
  }, [assistantNotice]);

  useEffect(() => {
    const requestId = ++draftRequestRef.current;
    const message = input.trim();
    if (!draftEndpoint || message === "") {
      lastDraftKeyRef.current = null;
      if (!emptyDraftNotifiedRef.current) {
        emptyDraftNotifiedRef.current = true;
        onDraft?.(null);
      }
      return;
    }
    emptyDraftNotifiedRef.current = false;
    const draftKey = `${message}:${JSON.stringify(draftBody ?? {})}`;
    if (lastDraftKeyRef.current === draftKey) return;
    lastDraftKeyRef.current = draftKey;

    const timer = window.setTimeout(() => {
      void apiPost<{ action?: AccountantExpenseAction }>(
        draftEndpoint,
        { ...draftBody, message },
        token,
      )
        .then((data) => {
          if (!cancelledRef.current && requestId === draftRequestRef.current) {
            onDraft?.(data.action ?? null);
          }
        })
        .catch(() => {
          if (!cancelledRef.current && requestId === draftRequestRef.current) {
            onDraft?.(null);
          }
        });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [draftBody, draftEndpoint, input, onDraft, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /** Envía el texto al backend y agrega la respuesta real, o marca el mensaje como fallido. */
  async function send(text: string, userMessageId: string) {
    setBusy(true);
    try {
      const data = await apiPost<{
        response: string;
        view?: ChatView | null;
        action?: AccountantExpenseAction;
      }>(endpoint, { ...extraBody, message: text }, token);
      if (cancelledRef.current) return;
      onView?.(data.view ?? null);
      onAction?.(data.action ?? null);
      const assistantMessageId = crypto.randomUUID();
      if (data.view) setActiveViewMessageId(assistantMessageId);
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMessageId,
          role: "assistant",
          text: data.response,
          ...(data.view ? { view: data.view } : {}),
        },
      ]);
    } catch {
      if (cancelledRef.current) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === userMessageId ? { ...m, failed: true } : m)),
      );
    } finally {
      if (!cancelledRef.current) setBusy(false);
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const id = crypto.randomUUID();
    setInput("");
    setMessages((prev) => [...prev, { id, role: "user", text }]);
    void send(text, id);
  }

  function retry(message: ChatMessage) {
    if (busy) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === message.id ? { ...m, failed: false } : m)),
    );
    void send(message.text, message.id);
  }

  function selectView(message: ChatMessage): void {
    if (!message.view) return;
    onView?.(message.view);
    setActiveViewMessageId(message.id);
    messageRefs.current.get(message.id)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label="Abrir asistente"
        title="Abrir asistente"
        className="flex h-full min-h-0 w-full items-start justify-center rounded-lg border border-hairline-soft bg-canvas p-3 hover:bg-cream"
      >
        <img
          src={BloubAttentif}
          alt=""
          aria-hidden="true"
          className="h-12 w-12"
        />
      </button>
    );
  }

  return (
    <section className="relative flex h-[70dvh] min-h-[360px] flex-col gap-4 lg:h-full">
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label="Contraer asistente"
        title="Contraer asistente"
        className="absolute right-3 top-3 z-10 rounded-full bg-canvas p-1 hover:bg-cream"
      >
        <img
          src={BloubAttentif}
          alt=""
          aria-hidden="true"
          className="h-8 w-8"
        />
      </button>
      {visualMessages.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto rounded-lg border border-hairline-soft px-3 py-2 sm:hidden">
          <span className="shrink-0 text-[10px] text-steel">
            Visualizaciones
          </span>
          {visualMessages.map((message) => {
            const active = activeViewMessageId === message.id;
            return (
              <button
                key={`mobile-marker-${message.id}`}
                type="button"
                onClick={() => selectView(message)}
                aria-label="Volver a esta visualización"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-canvas ${active ? "bg-canvas" : "bg-primary"}`}
              >
                {active ? (
                  <img
                    src={pulseRing}
                    alt=""
                    aria-hidden="true"
                    className="h-4 w-4"
                    style={{
                      filter:
                        "brightness(0) saturate(100%) invert(36%) sepia(99%) saturate(3400%) hue-rotate(5deg) brightness(103%) contrast(103%)",
                    }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
      <div
        ref={chatScrollRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-lg border border-hairline-soft p-6"
      >
        {messages.length === 0 && (
          <p className="text-sm text-steel">{t("chat.empty")}</p>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            ref={(node) => {
              if (node) messageRefs.current.set(m.id, node);
              else messageRefs.current.delete(m.id);
            }}
            className={`max-w-[80%] rounded-lg px-4 py-2 text-sm ${
              m.role === "user"
                ? "self-end bg-ink text-white"
                : m.id === activeViewMessageId && m.view
                  ? "self-start border-2 border-primary bg-cream"
                  : "self-start border border-beige-deep bg-cream"
            }`}
          >
            <span className="mb-1 block text-xs opacity-70">
              {m.role === "user" ? t("chat.you") : t("chat.assistant")}
            </span>
            <span className="whitespace-pre-wrap">{m.text}</span>
            {m.view ? (
              <button
                type="button"
                onClick={() => selectView(m)}
                className="mt-2 block text-xs font-medium text-primary-deep underline decoration-dotted underline-offset-2"
              >
                {m.view.type === "table"
                  ? t("chat.viewAsTable")
                  : m.view.type === "card"
                    ? t("chat.viewTotal")
                    : t("chat.viewAsLine")}
              </button>
            ) : null}
          </div>
        ))}

        {failedMessage && (
          <Alert
            variant="error"
            action={{
              label: t("chat.retry"),
              onClick: () => retry(failedMessage),
              disabled: busy,
            }}
          >
            {t("chat.errorSend")}
          </Alert>
        )}
        {busy && <p className="text-xs text-steel">{t("chat.thinking")}</p>}
        <div ref={bottomRef} />
      </div>

      {visualMessages.length > 0 ? (
        <div className="pointer-events-none absolute bottom-16 left-[-8px] top-0 hidden w-5 sm:block">
          <span
            className="absolute left-1/2 w-1 -translate-x-1/2 bg-primary/40"
            style={{
              top: `${50 / visualMessages.length}%`,
              bottom: `${50 / visualMessages.length}%`,
            }}
          />
          {visualMessages.map((message, index) => {
            const active = activeViewMessageId === message.id;
            return (
              <button
                key={`marker-${message.id}`}
                type="button"
                title={
                  message.view?.type === "table"
                    ? t("chat.viewAsTable")
                    : message.view?.type === "card"
                      ? t("chat.viewTotal")
                      : t("chat.viewAsLine")
                }
                aria-label="Volver a esta visualización"
                onClick={() => selectView(message)}
                className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 rounded-full border-2 border-canvas  transition-transform hover:scale-125 ${active ? "h-5 w-5 bg-canvas" : "h-3 w-3 bg-primary"}`}
                style={{
                  top: `${((index + 0.5) / visualMessages.length) * 100}%`,
                }}
              >
                {active ? (
                  <img
                    src={pulseRing}
                    alt=""
                    aria-hidden="true"
                    className="h-5 w-5"
                    style={{
                      filter:
                        "brightness(0) saturate(100%) invert(36%) sepia(99%) saturate(3400%) hue-rotate(5deg) brightness(103%) contrast(103%)",
                    }}
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {draftControls?.(input, setInput)}
      <form onSubmit={handleSubmit} className="flex items-end gap-3">
        <label htmlFor="chat-input" className="sr-only">
          {t("chat.placeholder")}
        </label>
        <textarea
          id="chat-input"
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("chat.placeholder")}
          disabled={busy}
          className="min-h-11 flex-1 resize-y rounded-lg border border-hairline-strong px-3 py-2 text-sm focus:border-2 focus:border-primary focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={busy || input.trim() === ""}
          className="h-11 rounded-lg bg-primary px-5 text-sm font-medium text-on-primary disabled:bg-hairline disabled:text-muted"
        >
          {t("chat.send")}
        </button>
      </form>
    </section>
  );
};
