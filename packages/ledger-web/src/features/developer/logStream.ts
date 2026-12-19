export type LogLevel = "debug" | "info" | "warn" | "error";

export interface DevLogEntry {
  readonly timestamp: number;
  readonly level: LogLevel;
  readonly component: string;
  readonly message: string;
  readonly metadata?: Record<string, unknown>;
}

export type DevLogStreamMessage =
  | { readonly type: "initial"; readonly entries: readonly DevLogEntry[] }
  | { readonly type: "entry"; readonly entry: DevLogEntry };

export interface DevLogStreamStatus {
  readonly connected: boolean;
  readonly error: string | null;
}

type MessageHandler = (message: DevLogStreamMessage) => void;
type StatusHandler = (status: DevLogStreamStatus) => void;

const MAX_HISTORY = 1000;
const CLOSE_DELAY_MS = 5000;
const RECONNECT_DELAY_MS = 3000;

let controller: AbortController | null = null;
let connecting = false;
let connected = false;
let lastError: string | null = null;
let history: DevLogStreamMessage[] = [];
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
const messageHandlers = new Set<MessageHandler>();
const statusHandlers = new Set<StatusHandler>();

function emitStatus(): void {
  const status = { connected, error: lastError };
  for (const handler of statusHandlers) handler(status);
}

function dispatch(message: DevLogStreamMessage): void {
  history.push(message);
  if (history.length > MAX_HISTORY) {
    history.splice(0, history.length - MAX_HISTORY);
  }
  for (const handler of messageHandlers) handler(message);
}

function parseMessage(block: string): DevLogStreamMessage | null {
  const data = block
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .join("\n");
  if (!data) return null;
  try {
    return JSON.parse(data) as DevLogStreamMessage;
  } catch {
    return null;
  }
}

async function readStream(signal: AbortSignal): Promise<void> {
  const response = await fetch("/api/dev/logs/stream", {
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!response.ok) throw new Error(`Logs SSE respondió ${response.status}`);
  if (!response.body) throw new Error("Logs SSE no tiene cuerpo de respuesta");

  connected = true;
  lastError = null;
  emitStatus();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      buffer += decoder.decode(result.value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const message = parseMessage(block);
        if (message) dispatch(message);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function openStream(): void {
  if (controller || connecting || messageHandlers.size === 0) return;
  connecting = true;
  const nextController = new AbortController();
  controller = nextController;
  void readStream(nextController.signal)
    .catch((error: unknown) => {
      if (nextController.signal.aborted) return;
      connected = false;
      lastError = error instanceof Error ? error.message : "Conexión perdida";
      emitStatus();
    })
    .finally(() => {
      connecting = false;
      if (controller === nextController) controller = null;
      if (messageHandlers.size > 0 && !reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          openStream();
        }, RECONNECT_DELAY_MS);
      }
    });
}

function closeStream(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  controller?.abort();
  controller = null;
  connecting = false;
  connected = false;
  lastError = null;
  emitStatus();
}

export function subscribeDevLogStream(
  handler: MessageHandler,
  replay = false,
): () => void {
  if (replay) {
    for (const message of history) handler(message);
  }
  messageHandlers.add(handler);
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = null;
  }
  openStream();

  return () => {
    messageHandlers.delete(handler);
    if (messageHandlers.size === 0 && !closeTimer) {
      closeTimer = setTimeout(() => {
        closeTimer = null;
        if (messageHandlers.size === 0) closeStream();
      }, CLOSE_DELAY_MS);
    }
  };
}

export function subscribeDevLogStatus(handler: StatusHandler): () => void {
  statusHandlers.add(handler);
  handler({ connected, error: lastError });
  return () => statusHandlers.delete(handler);
}
