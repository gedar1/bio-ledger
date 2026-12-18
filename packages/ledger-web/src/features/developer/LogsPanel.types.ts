import type { DevLogEntry } from "./logStream";

export interface LogsPanelProps {
  readonly onClose?: () => void;
}

export interface LogFilterState {
  readonly level: "" | DevLogEntry["level"];
  readonly component: string;
  readonly search: string;
}
