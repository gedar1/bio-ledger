import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { ChevronDown, ChevronRight, Pause, Play, Trash2 } from "lucide-react";
import type { LogsPanelProps, LogFilterState } from "./LogsPanel.types";
import type { DevLogEntry } from "./logStream";
import { subscribeDevLogStatus, subscribeDevLogStream } from "./logStream";

const MAX_ENTRIES = 500;
const LEVELS: DevLogEntry["level"][] = ["debug", "info", "warn", "error"];

function entryKey(entry: DevLogEntry): string {
  return `${entry.timestamp}|${entry.component}|${entry.message}`;
}

function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString();
}

function levelClass(level: DevLogEntry["level"]): string {
  if (level === "error") return "text-red-400";
  if (level === "warn") return "text-amber-400";
  if (level === "debug") return "text-slate-400";
  return "text-blue-400";
}

export const LogsPanel: FC<LogsPanelProps> = () => {
  const [entries, setEntries] = useState<DevLogEntry[]>([]);
  const [filter, setFilter] = useState<LogFilterState>({
    level: "",
    component: "",
    search: "",
  });
  const [connected, setConnected] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedEntries, setExpandedEntries] = useState<Set<string>>(
    () => new Set(),
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);

  useEffect(
    () =>
      subscribeDevLogStatus((status) => {
        setConnected(status.connected);
        setError(status.error);
      }),
    [],
  );

  useEffect(() => {
    if (paused) return undefined;
    return subscribeDevLogStream((message) => {
      if (message.type === "initial") {
        setEntries((previous) => {
          const known = new Set(previous.map(entryKey));
          const fresh = message.entries.filter(
            (entry) => !known.has(entryKey(entry)),
          );
          const next = [...previous, ...fresh];
          return next.slice(-MAX_ENTRIES);
        });
      } else {
        setEntries((previous) => {
          if (
            previous.some(
              (entry) => entryKey(entry) === entryKey(message.entry),
            )
          ) {
            return previous;
          }
          return [...previous, message.entry].slice(-MAX_ENTRIES);
        });
      }
    }, true);
  }, [paused]);

  useEffect(() => {
    const handleVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (autoScrollRef.current && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [entries]);

  const components = useMemo(
    () =>
      [
        ...new Set(entries.map((entry) => entry.component).filter(Boolean)),
      ].sort(),
    [entries],
  );
  const filteredEntries = useMemo(
    () =>
      entries.filter((entry) => {
        if (filter.level && entry.level !== filter.level) return false;
        if (filter.component && entry.component !== filter.component)
          return false;
        if (filter.search) {
          const text =
            `${entry.component} ${entry.message} ${JSON.stringify(entry.metadata ?? {})}`.toLowerCase();
          if (!text.includes(filter.search.toLowerCase())) return false;
        }
        return true;
      }),
    [entries, filter],
  );

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-sm">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl text-white">
            Logs en tiempo real
          </h2>
          <p className="text-xs text-slate-400">
            {connected ? "Conectado" : "Desconectado"}
            {paused ? " · Pausado" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800"
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Reanudar" : "Pausar"}
          </button>
          <button
            type="button"
            onClick={() => setEntries([])}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800"
          >
            <Trash2 size={14} /> Limpiar
          </button>
        </div>
      </header>

      {error ? (
        <p className="mb-3 rounded-lg bg-amber-950/60 p-2 text-xs text-amber-300">
          {error}
        </p>
      ) : null}

      <div className="mb-3 grid gap-2 md:grid-cols-[auto_1fr_1fr]">
        <select
          aria-label="Filtrar logs por nivel"
          value={filter.level}
          onChange={(event) =>
            setFilter((previous) => ({
              ...previous,
              level: event.target.value as LogFilterState["level"],
            }))
          }
          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-2 text-xs text-slate-100"
        >
          <option value="">Todos los niveles</option>
          {LEVELS.map((level) => (
            <option key={level} value={level}>
              {level.toUpperCase()}
            </option>
          ))}
        </select>
        <select
          aria-label="Filtrar logs por componente"
          value={filter.component}
          onChange={(event) =>
            setFilter((previous) => ({
              ...previous,
              component: event.target.value,
            }))
          }
          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-2 text-xs text-slate-100"
        >
          <option value="">Todos los componentes</option>
          {components.map((component) => (
            <option key={component} value={component}>
              {component}
            </option>
          ))}
        </select>
        <input
          value={filter.search}
          onChange={(event) =>
            setFilter((previous) => ({
              ...previous,
              search: event.target.value,
            }))
          }
          placeholder="Buscar en logs..."
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
        />
      </div>

      <div
        ref={containerRef}
        onScroll={() => {
          if (!containerRef.current) return;
          const { scrollTop, scrollHeight, clientHeight } =
            containerRef.current;
          autoScrollRef.current = scrollHeight - scrollTop - clientHeight < 50;
        }}
        className="min-h-0 flex-1 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs"
      >
        {filteredEntries.length === 0 ? (
          <p className="text-slate-400">
            No hay logs para los filtros actuales.
          </p>
        ) : (
          filteredEntries.map((entry) => {
            const key = entryKey(entry);
            const isExpanded = expandedEntries.has(key);
            const hasMetadata = Boolean(entry.metadata);
            return (
              <div key={key} className="mb-2 border-b border-slate-800 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  {hasMetadata ? (
                    <button
                      type="button"
                      aria-label={
                        isExpanded ? "Ocultar detalles" : "Mostrar detalles"
                      }
                      onClick={() =>
                        setExpandedEntries((previous) => {
                          const next = new Set(previous);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        })
                      }
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      {isExpanded ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                    </button>
                  ) : (
                    <span className="w-[18px]" aria-hidden="true" />
                  )}
                  <span className="text-slate-500">
                    {formatTimestamp(entry.timestamp)}
                  </span>
                  <span className={levelClass(entry.level)}>
                    {entry.level.toUpperCase()}
                  </span>
                  <span className="text-cyan-300">{entry.component}</span>
                  <span className="text-slate-100">{entry.message}</span>
                </div>
                {isExpanded && entry.metadata ? (
                  <pre className="ml-6 mt-1 whitespace-pre-wrap rounded bg-slate-900 p-2 text-slate-400">
                    {JSON.stringify(entry.metadata, null, 2)}
                  </pre>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
