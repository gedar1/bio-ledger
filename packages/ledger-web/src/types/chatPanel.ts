import type { ReactNode } from "react";

export interface AccountantExpenseAction {
  version: 1;
  kind: "expense_registration";
  status: "client_required" | "form_ready";
  pending_controls: {
    client: boolean;
    vat: boolean;
    category: boolean;
  };
  suggested_client?: {
    tenant_id: string;
    display_name: string;
  };
  extracted: {
    importe_cents?: number;
    fecha?: string;
    tasa_btw?: 0 | 9 | 21;
    categoria_id?: number;
    confidence: {
      amount?: number;
      date?: number;
      vat?: number;
      category?: number;
    };
  };
}

export interface ChatPanelProps {
  /** Token del cliente; cada mensaje se envía con su Authorization. */
  token: string;
  /** Recibe o limpia la vista de datos cuando la respuesta la trae. */
  onView?: (view: ChatView | null) => void;
  /** Recibe o limpia una acción estructurada del backend. */
  onAction?: (action: AccountantExpenseAction | null) => void;
  /** Mensaje externo que se agrega al historial como respuesta del asistente. */
  assistantNotice?: string | null;
  /** Endpoint opcional para extraer un borrador mientras el usuario escribe. */
  draftEndpoint?: string;
  /** Recibe el borrador semántico actual sin ejecutar ninguna acción. */
  onDraft?: (action: AccountantExpenseAction | null) => void;
  /** Incremento que limpia el texto pendiente del input. */
  clearInputSignal?: number;
  /** Datos autenticados adicionales para la extracción del borrador. */
  draftBody?: Record<string, unknown>;
  /** Controles compactos que aparecen encima del input del chat. */
  draftControls?: (
    input: string,
    setInput: (value: string) => void,
  ) => ReactNode;
  /** Ruta de la API a la que se envían los mensajes. Por defecto "chat". */
  endpoint?: string;
  /** Campos extra que viajan con cada mensaje. */
  extraBody?: Record<string, unknown>;
  /** Permite conservar el chat montado mientras se contrae el panel. */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

/** Tabla que el backend envía junto a la respuesta. Los importes llegan ya formateados. */
/** Valor crudo que manda el backend: texto o número. */
export type ChatCell = string | number;
/** Cómo se muestra un valor. Los importes llegan en céntimos. */
export type ValueFormat = "text" | "cents" | "count" | "month";

/** Vista de datos del backend. Trae claves y valores crudos; el front traduce y da formato. */
export type ChatView =
  | {
      type: "table";
      titleKey: string;
      params: Record<string, ChatCell>;
      columns: { key: string; format: ValueFormat }[];
      rows: ChatCell[][];
      /** Total en céntimos, si la tabla tiene columna de importe. */
      total?: number;
    }
  | {
      type: "card";
      titleKey: string;
      params: Record<string, ChatCell>;
      items: { key: string; format: ValueFormat; value: ChatCell }[];
    };

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  view?: ChatView;
  /** Mensaje del usuario que falló; permite reintentarlo. */
  failed?: boolean;
}
