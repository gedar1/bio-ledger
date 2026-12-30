import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiPost } from "../api";
import type { AccountantExpenseAction, ChatMessage, ChatView } from "../types";

export function useChatConversation({
  token,
  endpoint = "chat",
  extraBody,
  onView,
  onAction,
  assistantNotice,
  clearInputSignal,
}: Readonly<{
  token: string;
  endpoint?: string;
  extraBody?: Record<string, unknown>;
  onView?: (view: ChatView | null) => void;
  onAction?: (action: AccountantExpenseAction | null) => void;
  assistantNotice?: string | null;
  clearInputSignal?: number;
}>) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeViewMessageId, setActiveViewMessageId] = useState<string | null>(null);
  const cancelledRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);
  useEffect(() => setInput(""), [clearInputSignal]);
  useEffect(() => {
    if (!assistantNotice || cancelledRef.current) return;
    setMessages((previous) => [
      ...previous,
      { id: crypto.randomUUID(), role: "assistant", text: assistantNotice },
    ]);
  }, [assistantNotice]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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
      setMessages((previous) => [
        ...previous,
        { id: assistantMessageId, role: "assistant", text: data.response, ...(data.view ? { view: data.view } : {}) },
      ]);
    } catch {
      if (cancelledRef.current) return;
      setMessages((previous) => previous.map((message) => message.id === userMessageId ? { ...message, failed: true } : message));
    } finally {
      if (!cancelledRef.current) setBusy(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const id = crypto.randomUUID();
    setInput("");
    setMessages((previous) => [...previous, { id, role: "user", text }]);
    void send(text, id);
  }

  function retry(message: ChatMessage) {
    if (busy) return;
    setMessages((previous) => previous.map((item) => item.id === message.id ? { ...item, failed: false } : item));
    void send(message.text, message.id);
  }

  function selectView(message: ChatMessage) {
    if (!message.view) return;
    onView?.(message.view);
    setActiveViewMessageId(message.id);
    messageRefs.current.get(message.id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return {
    messages,
    input,
    setInput,
    busy,
    failedMessage: messages.find((message) => message.failed),
    bottomRef,
    messageRefs,
    activeViewMessageId,
    handleSubmit,
    retry,
    selectView,
  };
}
