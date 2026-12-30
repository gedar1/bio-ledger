import { useRef, useState, type FC, type PointerEvent } from "react";
import { Bug, GripHorizontal, X } from "lucide-react";
import { BioCoreToolsPanel } from "./BioCoreToolsPanel";
import { JevEvaluationPanel } from "./JevEvaluationPanel";
import { LogsPanel } from "./LogsPanel";
import type { LedgerJevProfile } from "./developerTypes";

type DeveloperTab = "logs" | "jev" | "tools";
type Position = { readonly x: number; readonly y: number };

const POSITION_KEY = "ledger.devtools.position";

function loadPosition(): Position {
  try {
    const stored = sessionStorage.getItem(POSITION_KEY);
    if (!stored) return { x: 0, y: 0 };
    const parsed = JSON.parse(stored) as Partial<Position>;
    return {
      x: typeof parsed.x === "number" ? parsed.x : 0,
      y: typeof parsed.y === "number" ? parsed.y : 0,
    };
  } catch {
    return { x: 0, y: 0 };
  }
}

export const DeveloperTools: FC<{
  readonly initialProfile: LedgerJevProfile;
}> = ({ initialProfile }) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<DeveloperTab>("logs");
  const [profile, setProfile] = useState<LedgerJevProfile>(initialProfile);
  const [catalogOverrides, setCatalogOverrides] = useState<
    Record<string, string>
  >({});
  const [candidateName, setCandidateName] = useState("");
  const [candidateDescription, setCandidateDescription] = useState("");
  const [position, setPosition] = useState<Position>(loadPosition);
  const draggingRef = useRef<{
    startX: number;
    startY: number;
    position: Position;
  } | null>(null);

  function changeProfile(nextProfile: LedgerJevProfile): void {
    setProfile(nextProfile);
    setCatalogOverrides({});
  }

  function closeTools(): void {
    setOpen(false);
    setCatalogOverrides({});
    setCandidateName("");
    setCandidateDescription("");
  }
  function startDragging(event: PointerEvent<HTMLElement>): void {
    if ((event.target as HTMLElement).closest("button")) return;
    draggingRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag(event: PointerEvent<HTMLElement>): void {
    const dragState = draggingRef.current;
    if (!dragState) return;
    const next = {
      x: dragState.position.x + event.clientX - dragState.startX,
      y: dragState.position.y + event.clientY - dragState.startY,
    };
    setPosition(next);
    sessionStorage.setItem(POSITION_KEY, JSON.stringify(next));
  }

  function stopDragging(event: PointerEvent<HTMLElement>): void {
    draggingRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir herramientas de desarrollo"
        className="pointer-events-auto fixed bottom-5 right-5 inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg transition hover:bg-slate-700"
      >
        <Bug size={16} />
        BioCore Tools
      </button>

      {open ? (
        <section
          aria-label="Herramientas de desarrollo"
          style={{ transform: `translate(${position.x}px, ${position.y}px)` }}
          className="pointer-events-auto fixed bottom-6 right-6 flex h-[min(88vh,760px)] w-[min(92vw,1100px)] flex-col rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
        >
          <header
            onPointerDown={startDragging}
            onPointerMove={drag}
            onPointerUp={stopDragging}
            className="flex cursor-move touch-none items-center justify-between border-b border-slate-700 px-5 py-4"
          >
            <div className="flex items-center gap-4">
              <GripHorizontal size={18} className="text-slate-500" />
              <div>
                <h2 className="font-serif text-2xl text-white">
                  BioCore Tools
                </h2>
              </div>
              <nav className="flex gap-2 ">
                <button
                  type="button"
                  onClick={() => setTab("logs")}
                  className={`rounded-lg px-3 py-2 text-sm ${tab === "logs" ? "bg-slate-700 text-white" : "text-slate-400 hover:bg-slate-800"}`}
                >
                  Logs
                </button>
                <button
                  type="button"
                  onClick={() => setTab("jev")}
                  className={`rounded-lg px-3 py-2 text-sm ${tab === "jev" ? "bg-slate-700 text-white" : "text-slate-400 hover:bg-slate-800"}`}
                >
                  Jev Lab
                </button>
                <button
                  type="button"
                  onClick={() => setTab("tools")}
                  className={`rounded-lg px-3 py-2 text-sm ${tab === "tools" ? "bg-slate-700 text-white" : "text-slate-400 hover:bg-slate-800"}`}
                >
                  Tools
                </button>
              </nav>
            </div>
            <button
              type="button"
              onClick={closeTools}
              aria-label="Cerrar herramientas de desarrollo"
              className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X size={18} />
            </button>
          </header>

          <div className="flex min-h-0 flex-1 p-4">
            <div className={tab === "logs" ? "flex min-h-0 flex-1" : "hidden"}>
              <LogsPanel />
            </div>
            <div className={tab === "jev" ? "flex min-h-0 flex-1" : "hidden"}>
              <JevEvaluationPanel
                profile={profile}
                catalogOverrides={catalogOverrides}
                candidateName={candidateName}
                candidateDescription={candidateDescription}
                onCandidateNameChange={setCandidateName}
                onCandidateDescriptionChange={setCandidateDescription}
              />
            </div>
            <div className={tab === "tools" ? "flex min-h-0 flex-1" : "hidden"}>
              <BioCoreToolsPanel
                profile={profile}
                onProfileChange={changeProfile}
                overrides={catalogOverrides}
                onOverridesChange={setCatalogOverrides}
              />
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
};
