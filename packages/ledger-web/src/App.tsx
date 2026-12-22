import { useState, type ReactNode } from "react";
import logo from "./assets/images/logo_ledger_2.png";
import { useTranslation } from "react-i18next";
import {
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  changeLanguageOption,
  clearSession,
  LANGUAGES,
  loadSession,
  type Session,
} from "./shared";
import {
  AccountantChatPage,
  ChatPage,
  ClientsPage,
  ExpensesPage,
  LoginPage,
  ReviewPage,
  StatementPage,
} from "./pages";
import { DeveloperTools } from "./features/developer";
import "./App.css";

function Shell({
  session,
  children,
}: Readonly<{
  session: Session;
  children: ReactNode;
}>) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [, force] = useState(0);

  function logout() {
    clearSession();
    void navigate("/login", { replace: true });
  }

  function changeLanguage(lang: (typeof LANGUAGES)[number]) {
    changeLanguageOption(lang);
    force((n) => n + 1);
  }

  const link = ({ isActive }: { isActive: boolean }) =>
    `text-sm ${isActive ? "text-primary font-medium" : "text-slate hover:text-ink"}`;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-hairline-soft">
        <div className="mx-auto flex max-w-8xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-8">
            <img className="w-24" src={logo} alt="Bio Ledger" />
            <nav className="flex gap-6">
              {session.role === "accountant" ? (
                <NavLink to="/contador/asistente" className={link}>
                  {t("nav.clients")}
                </NavLink>
              ) : (
                <>
                  <NavLink to="/cliente/gastos" className={link}>
                    {t("nav.expenses")}
                  </NavLink>
                  <NavLink to="/cliente/estado" className={link}>
                    {t("nav.statement")}
                  </NavLink>
                  <NavLink to="/cliente/chat" className={link}>
                    {t("nav.chat")}
                  </NavLink>
                </>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <select
              aria-label="language"
              value={i18n.language}
              onChange={(e) =>
                changeLanguage(e.target.value as (typeof LANGUAGES)[number])
              }
              className="h-9 rounded-lg border border-hairline-strong bg-canvas px-2 text-sm"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {t(`lang.${lang}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={logout}
              className="text-sm text-steel hover:text-ink"
            >
              {t("nav.logout")}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-6 max-w-8xl  py-4">{children}</main>
    </div>
  );
}

/** Solo entra un token de contador; un cliente se envía a su pantalla. */
function AccountantRoute({ session }: Readonly<{ session: Session | null }>) {
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "accountant")
    return <Navigate to="/cliente/gastos" replace />;
  return (
    <Shell session={session}>
      <ClientsPage token={session.token} />
    </Shell>
  );
}

/** Estado de cuenta de un cliente, visto por el contador. */
function AccountantStatementRoute({
  session,
}: Readonly<{ session: Session | null }>) {
  const { tenantId = "" } = useParams();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "accountant")
    return <Navigate to="/cliente/gastos" replace />;
  return (
    <Shell session={session}>
      <StatementPage
        role="accountant"
        token={session.token}
        tenantId={tenantId}
      />
    </Shell>
  );
}

/** Estado de cuenta del propio cliente. */
function ClientStatementRoute({
  session,
}: Readonly<{ session: Session | null }>) {
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "client")
    return <Navigate to="/contador/clientes" replace />;
  return (
    <Shell session={session}>
      <StatementPage role="client" token={session.token} />
    </Shell>
  );
}

/** Chat del cliente con el asistente. */
function AccountantChatRoute({
  session,
}: Readonly<{ session: Session | null }>) {
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "accountant")
    return <Navigate to="/cliente/gastos" replace />;
  return (
    <Shell session={session}>
      <AccountantChatPage token={session.token} />
    </Shell>
  );
}

function ClientChatRoute({ session }: Readonly<{ session: Session | null }>) {
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "client")
    return <Navigate to="/contador/clientes" replace />;
  return (
    <Shell session={session}>
      <ChatPage token={session.token} />
    </Shell>
  );
}

/** Revisión de un cliente de la cuenta del contador. */
function AccountantReviewRoute({
  session,
}: Readonly<{ session: Session | null }>) {
  const { tenantId = "" } = useParams();
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "accountant")
    return <Navigate to="/cliente/gastos" replace />;
  return (
    <Shell session={session}>
      <ReviewPage token={session.token} tenantId={tenantId} />
    </Shell>
  );
}

/** Solo entra un token de cliente; sin cambio de contraseña pendiente. */
function ClientRoute({ session }: Readonly<{ session: Session | null }>) {
  if (!session) return <Navigate to="/login" replace />;
  if (session.role !== "client")
    return <Navigate to="/contador/clientes" replace />;
  return (
    <Shell session={session}>
      <ExpensesPage token={session.token} />
    </Shell>
  );
}

export default function App() {
  const location = useLocation();
  const session = loadSession();
  return (
    <>
      <Routes location={location}>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/contador/clientes"
          element={<AccountantRoute session={session} />}
        />
        <Route
          path="/contador/clientes/:tenantId"
          element={<AccountantReviewRoute session={session} />}
        />
        <Route
          path="/cliente/gastos"
          element={<ClientRoute session={session} />}
        />
        <Route
          path="/cliente/estado"
          element={<ClientStatementRoute session={session} />}
        />
        <Route
          path="/cliente/chat"
          element={<ClientChatRoute session={session} />}
        />
        <Route
          path="/contador/clientes/:tenantId/estado"
          element={<AccountantStatementRoute session={session} />}
        />
        <Route
          path="/contador/asistente"
          element={<AccountantChatRoute session={session} />}
        />
        <Route
          path="*"
          element={
            <Navigate
              to={
                session
                  ? session.role === "accountant"
                    ? "/contador/clientes"
                    : "/cliente/gastos"
                  : "/login"
              }
              replace
            />
          }
        />
      </Routes>
      {session ? (
        <DeveloperTools
          initialProfile={
            session.role === "client" ? "ledger-cliente" : "ledger-contador"
          }
        />
      ) : null}
    </>
  );
}
