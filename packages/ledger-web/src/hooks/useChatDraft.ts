import { useEffect, useRef } from "react";
import { apiPost } from "../api";
import type { AccountantExpenseAction } from "../types";

export function useChatDraft({
  input,
  draftEndpoint,
  draftBody,
  token,
  onDraft,
}: Readonly<{
  input: string;
  draftEndpoint?: string;
  draftBody?: Record<string, unknown>;
  token: string;
  onDraft?: (action: AccountantExpenseAction | null) => void;
}>) {
  const requestRef = useRef(0);
  const lastKeyRef = useRef<string | null>(null);
  const emptyNotifiedRef = useRef(false);

  useEffect(() => {
    const requestId = ++requestRef.current;
    const message = input.trim();
    if (!draftEndpoint || message === "") {
      lastKeyRef.current = null;
      if (!emptyNotifiedRef.current) {
        emptyNotifiedRef.current = true;
        onDraft?.(null);
      }
      return;
    }

    emptyNotifiedRef.current = false;
    const draftKey = `${message}:${JSON.stringify(draftBody ?? {})}`;
    if (lastKeyRef.current === draftKey) return;
    lastKeyRef.current = draftKey;

    const timer = window.setTimeout(() => {
      void apiPost<{ action?: AccountantExpenseAction }>(
        draftEndpoint,
        { ...draftBody, message },
        token,
      )
        .then((data) => {
          if (requestId === requestRef.current) onDraft?.(data.action ?? null);
        })
        .catch(() => {
          if (requestId === requestRef.current) onDraft?.(null);
        });
    }, 450);

    return () => window.clearTimeout(timer);
  }, [draftBody, draftEndpoint, input, onDraft, token]);
}
