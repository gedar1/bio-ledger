import { useEffect, useRef, useState } from "react";
import type { DevLogEntry } from "./logStream";
import { subscribeDevLogStatus, subscribeDevLogStream } from "./logStream";

const MAX_ENTRIES = 500;

function entryKey(entry: DevLogEntry): string {
  return `${entry.timestamp}|${entry.component}|${entry.message}`;
}

export function useLogStream() {
  const [entries, setEntries] = useState<DevLogEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
          return [...previous, ...message.entries.filter((entry) => !known.has(entryKey(entry)))].slice(-MAX_ENTRIES);
        });
      } else {
        setEntries((previous) =>
          previous.some((entry) => entryKey(entry) === entryKey(message.entry))
            ? previous
            : [...previous, message.entry].slice(-MAX_ENTRIES),
        );
      }
    }, true);
  }, [paused]);

  useEffect(() => {
    const handleVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (autoScrollRef.current && containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [entries]);

  return {
    entries,
    setEntries,
    connected,
    paused,
    setPaused,
    error,
    containerRef,
    autoScrollRef,
  };
}
