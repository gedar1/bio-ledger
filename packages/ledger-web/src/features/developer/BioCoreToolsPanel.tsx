import { useEffect, useState, type FC } from "react";
import { RotateCcw } from "lucide-react";
import { apiPost } from "../../api";
import type { LedgerJevProfile } from "./developerTypes";

interface BioCoreToolsPanelProps {
  readonly profile: LedgerJevProfile;
  readonly onProfileChange: (profile: LedgerJevProfile) => void;
  readonly overrides: Readonly<Record<string, string>>;
  readonly onOverridesChange: (overrides: Record<string, string>) => void;
}

export const BioCoreToolsPanel: FC<BioCoreToolsPanelProps> = ({
  profile,
  onProfileChange,
  overrides,
  onOverridesChange,
}) => {
  const [catalog, setCatalog] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void apiPost<{ catalog: Record<string, string> }>("dev/jev-catalog", {
      profile,
    })
      .then((response) => {
        if (!cancelled) setCatalog(response.catalog);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : "No se pudo cargar el catálogo",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [profile]);

  function updateOverride(name: string, value: string): void {
    const next = { ...overrides };
    if (value === catalog[name]) delete next[name];
    else next[name] = value;
    onOverridesChange(next);
  }

  function reset(): void {
    onOverridesChange({});
  }

  const entries = Object.entries(catalog);

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-sm">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl text-white">BioCore Tools</h2>
          <p className="text-xs text-slate-400">
            Edita descripciones experimentales para Jev. No modifica el
            proyecto.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-400">
            Perfil
            <select
              value={profile}
              onChange={(event) =>
                onProfileChange(event.target.value as LedgerJevProfile)
              }
              className="ml-2 rounded border border-slate-700 bg-slate-800 px-2 py-2 text-xs text-slate-100"
            >
              <option value="ledger-contador">Contador</option>
              <option value="ledger-cliente">Cliente</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800"
        >
          <RotateCcw size={14} /> Restaurar originales
        </button>
      </header>

      {error ? (
        <p className="mb-3 rounded-lg bg-red-950/60 p-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}
      {loading ? (
        <p className="text-sm text-slate-400">Cargando catálogo...</p>
      ) : null}
      {!loading && entries.length === 0 && !error ? (
        <p className="text-sm text-slate-400">
          No hay herramientas disponibles.
        </p>
      ) : null}

      <div className="min-h-0 flex-1 space-y-3 overflow-auto pr-1">
        {entries.map(([name, description]) => {
          const value = overrides[name] ?? description;
          const isModified = Object.hasOwn(overrides, name);
          return (
            <label
              key={name}
              className="block rounded-lg border border-slate-700 bg-slate-950 p-3"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm text-cyan-300">{name}</span>
                {isModified ? (
                  <span className="text-[11px] text-amber-300">
                    experimental
                  </span>
                ) : null}
              </div>
              <textarea
                value={value}
                onChange={(event) => updateOverride(name, event.target.value)}
                rows={3}
                className="w-full resize-y rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-100 outline-none focus:border-cyan-500"
              />
            </label>
          );
        })}
      </div>
    </section>
  );
};
