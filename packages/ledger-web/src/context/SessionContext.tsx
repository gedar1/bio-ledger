import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clearSession, saveSession, type Session } from "@/shared";
import { clearResourceCache } from "../cache/resourceCache";

interface SessionContextValue {
  session: Session | null;
  token: string | null;
  role: Session["role"] | null;
  setSession: (session: Session) => void;
  logout: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  initialSession,
  children,
}: Readonly<{ initialSession: Session | null; children: ReactNode }>) {
  const [session, setCurrentSession] = useState<Session | null>(initialSession);
  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      token: session?.token ?? null,
      role: session?.role ?? null,
      setSession: (next) => {
        saveSession(next);
        setCurrentSession(next);
      },
      logout: () => {
        clearSession();
        clearResourceCache();
        setCurrentSession(null);
      },
    }),
    [session],
  );
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value)
    throw new Error("useSession debe usarse dentro de SessionProvider");
  return value;
}
