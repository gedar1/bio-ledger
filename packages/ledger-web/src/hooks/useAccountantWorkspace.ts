import { useMemo, useReducer, useRef } from "react";
import type {
  AccountantClientOverview,
  AccountantExpenseAction,
  AccountantOverview,
  Category,
  ChatView,
  ClientRow,
} from "../types";
import type { AccountantDraftPatch } from "../components";

type CenterPanel =
  | "overview"
  | "pending"
  | "approved"
  | "statement"
  | "chat-result"
  | "expense-capture";

interface WorkspaceState {
  centerPanel: CenterPanel;
  pendingWithoutSupport: boolean;
  view: ChatView | null;
  action: AccountantExpenseAction | null;
  assistantNotice: string | null;
  clearInputSignal: number;
  clients: ClientRow[];
  selectedClientId: string | null;
  clientsPanelCollapsed: boolean;
  chatPanelCollapsed: boolean;
  overview: AccountantOverview | null;
  clientOverview: AccountantClientOverview | null;
  draftCategories: Category[];
}

type WorkspaceAction =
  | { type: "panel"; panel: CenterPanel }
  | { type: "hide-panel"; panel: CenterPanel }
  | { type: "pending-filter"; value: boolean }
  | { type: "view"; value: ChatView | null }
  | { type: "expense-action"; value: AccountantExpenseAction | null }
  | { type: "notice"; value: string | null }
  | { type: "clear-input" }
  | { type: "clients"; value: ClientRow[] }
  | { type: "selected-client"; value: string | null }
  | { type: "clients-collapsed"; value: boolean }
  | { type: "chat-collapsed"; value: boolean }
  | { type: "overview-data"; value: AccountantOverview | null }
  | { type: "client-overview"; value: AccountantClientOverview | null }
  | { type: "draft-categories"; value: Category[] };

const initialState: WorkspaceState = {
  centerPanel: "overview",
  pendingWithoutSupport: false,
  view: null,
  action: null,
  assistantNotice: null,
  clearInputSignal: 0,
  clients: [],
  selectedClientId: null,
  clientsPanelCollapsed: false,
  chatPanelCollapsed: false,
  overview: null,
  clientOverview: null,
  draftCategories: [],
};

function reducer(
  state: WorkspaceState,
  action: WorkspaceAction,
): WorkspaceState {
  switch (action.type) {
    case "panel":
      return { ...state, centerPanel: action.panel };
    case "hide-panel":
      return state.centerPanel === action.panel
        ? { ...state, centerPanel: "overview" }
        : state;
    case "pending-filter":
      return { ...state, pendingWithoutSupport: action.value };
    case "view":
      return {
        ...state,
        view: action.value,
        centerPanel: action.value ? "chat-result" : state.centerPanel,
      };
    case "expense-action":
      return {
        ...state,
        action: action.value,
        centerPanel: action.value ? "expense-capture" : state.centerPanel,
      };
    case "notice":
      return { ...state, assistantNotice: action.value };
    case "clear-input":
      return { ...state, clearInputSignal: state.clearInputSignal + 1 };
    case "clients":
      return { ...state, clients: action.value };
    case "selected-client":
      return { ...state, selectedClientId: action.value, clientOverview: null };
    case "clients-collapsed":
      return { ...state, clientsPanelCollapsed: action.value };
    case "chat-collapsed":
      return { ...state, chatPanelCollapsed: action.value };
    case "overview-data":
      return { ...state, overview: action.value };
    case "client-overview":
      return { ...state, clientOverview: action.value };
    case "draft-categories":
      return { ...state, draftCategories: action.value };
  }
}

export function useAccountantWorkspace() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const draftOverridesRef = useRef<AccountantDraftPatch | null>(null);
  const draftBody = useMemo(
    () => ({
      categories: state.draftCategories.map(({ id, nombre }) => ({
        id,
        nombre,
      })),
    }),
    [state.draftCategories],
  );

  const setShowPendingExpenses = (value: boolean) => {
    dispatch(
      value
        ? { type: "panel", panel: "pending" }
        : { type: "hide-panel", panel: "pending" },
    );
  };
  const setShowStatement = (value: boolean) => {
    dispatch(
      value
        ? { type: "panel", panel: "statement" }
        : { type: "hide-panel", panel: "statement" },
    );
  };
  const setShowApprovedExpenses = (value: boolean) => {
    dispatch(
      value
        ? { type: "panel", panel: "approved" }
        : { type: "hide-panel", panel: "approved" },
    );
  };
  const setHasChatOutput = (value: boolean) => {
    dispatch(
      value
        ? { type: "panel", panel: "chat-result" }
        : { type: "hide-panel", panel: "chat-result" },
    );
  };
  const setAction = (
    value:
      | AccountantExpenseAction
      | null
      | ((
          previous: AccountantExpenseAction | null,
        ) => AccountantExpenseAction | null),
  ) =>
    dispatch({
      type: "expense-action",
      value: typeof value === "function" ? value(state.action) : value,
    });
  const setDraftCategories = (
    value: Category[] | ((previous: Category[]) => Category[]),
  ) =>
    dispatch({
      type: "draft-categories",
      value: typeof value === "function" ? value(state.draftCategories) : value,
    });
  const setCollapsed = (
    type: "clients-collapsed" | "chat-collapsed",
    value: boolean | ((previous: boolean) => boolean),
  ) =>
    dispatch({
      type,
      value:
        typeof value === "function"
          ? value(
              type === "clients-collapsed"
                ? state.clientsPanelCollapsed
                : state.chatPanelCollapsed,
            )
          : value,
    });

  return {
    centerPanel: state.centerPanel,
    view: state.view,
    setView: (value: ChatView | null) => dispatch({ type: "view", value }),
    showPendingExpenses: state.centerPanel === "pending",
    setShowPendingExpenses,
    showStatement: state.centerPanel === "statement",
    setShowStatement,
    showApprovedExpenses: state.centerPanel === "approved",
    setShowApprovedExpenses,
    pendingWithoutSupport: state.pendingWithoutSupport,
    setPendingWithoutSupport: (value: boolean) =>
      dispatch({ type: "pending-filter", value }),
    hasChatOutput: state.centerPanel === "chat-result",
    setHasChatOutput,
    action: state.action,
    setAction,
    assistantNotice: state.assistantNotice,
    setAssistantNotice: (value: string | null) =>
      dispatch({ type: "notice", value }),
    clearInputSignal: state.clearInputSignal,
    setClearInputSignal: (_updater?: (value: number) => number) =>
      dispatch({ type: "clear-input" }),
    clients: state.clients,
    setClients: (value: ClientRow[]) => dispatch({ type: "clients", value }),
    selectedClientId: state.selectedClientId,
    setSelectedClientId: (value: string | null) =>
      dispatch({ type: "selected-client", value }),
    clientsPanelCollapsed: state.clientsPanelCollapsed,
    setClientsPanelCollapsed: (
      value: boolean | ((previous: boolean) => boolean),
    ) => setCollapsed("clients-collapsed", value),
    chatPanelCollapsed: state.chatPanelCollapsed,
    setChatPanelCollapsed: (
      value: boolean | ((previous: boolean) => boolean),
    ) => setCollapsed("chat-collapsed", value),
    overview: state.overview,
    setOverview: (value: AccountantOverview | null) =>
      dispatch({ type: "overview-data", value }),
    clientOverview: state.clientOverview,
    setClientOverview: (value: AccountantClientOverview | null) =>
      dispatch({ type: "client-overview", value }),
    setDraftCategories,
    draftOverridesRef,
    draftBody,
  };
}
