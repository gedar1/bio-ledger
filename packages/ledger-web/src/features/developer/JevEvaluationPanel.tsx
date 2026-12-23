import { useState, type FC } from "react";
import { Play } from "lucide-react";
import { apiPost } from "../../api";
import type { LedgerJevCaseInput, LedgerJevProfile } from "./developerTypes";

interface JevCaseResult {
  readonly name: string;
  readonly message: string;
  readonly expected: string;
  readonly primaryStep: string;
  readonly primaryConfidence: number;
  readonly primaryProbabilities: Record<string, number>;
  readonly isMultiStep: number;
  readonly nextStep?: string;
  readonly nextConfidence?: number;
  readonly nextProbabilities?: Record<string, number>;
  readonly pass: boolean;
}

interface JevEvaluation {
  readonly model: string;
  readonly threshold: number;
  readonly toolCount: number;
  readonly cases: readonly JevCaseResult[];
  readonly failures: number;
}

function confidenceClass(value: number): string {
  if (value >= 0.7) return "text-emerald-400";
  if (value >= 0.4) return "text-amber-400";
  return "text-red-400";
}

interface JevQuestionResult {
  readonly model: string;
  readonly profile: LedgerJevProfile;
  readonly message: string;
  readonly primaryStep: string;
  readonly primaryConfidence: number;
  readonly primaryProbabilities: Record<string, number>;
  readonly isMultiStep: number;
  readonly nextStep?: string;
  readonly nextConfidence?: number;
  readonly nextProbabilities?: Record<string, number>;
}
interface JevEvaluationPanelProps {
  readonly profile: LedgerJevProfile;
  readonly catalogOverrides?: Readonly<Record<string, string>>;
  readonly candidateName: string;
  readonly candidateDescription: string;
  readonly onCandidateNameChange: (value: string) => void;
  readonly onCandidateDescriptionChange: (value: string) => void;
}

export const JevEvaluationPanel: FC<JevEvaluationPanelProps> = ({
  profile,
  catalogOverrides = {},
  candidateName,
  candidateDescription,
  onCandidateNameChange,
  onCandidateDescriptionChange,
}) => {
  const [result, setResult] = useState<JevEvaluation | null>(null);
  const [draftCases, setDraftCases] = useState<LedgerJevCaseInput[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualMessage, setManualMessage] = useState("");
  const [questionResult, setQuestionResult] =
    useState<JevQuestionResult | null>(null);
  const [questionRunning, setQuestionRunning] = useState(false);
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [editCases, setEditCases] = useState(false);

  async function runEvaluation(): Promise<void> {
    setRunning(true);
    setError(null);
    try {
      const evaluation = await apiPost<JevEvaluation>("dev/jev-evaluation", {
        catalogOverrides,
        profile,
        catalogAdditions:
          candidateName.trim() && candidateDescription.trim()
            ? [
                {
                  name: candidateName.trim(),
                  description: candidateDescription.trim(),
                },
              ]
            : [],
        ...(draftCases.length > 0 ? { cases: draftCases } : {}),
      });
      if ("error" in evaluation && typeof evaluation.error === "string") {
        throw new Error(evaluation.error);
      }
      setResult(evaluation);
      setDraftCases(
        evaluation.cases.map(({ name, message, expected }) => ({
          name,
          message,
          expected,
        })),
      );
    } catch (cause: unknown) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No se pudo ejecutar la evaluación",
      );
    } finally {
      setRunning(false);
    }
  }

  async function runQuestion(): Promise<void> {
    const message = manualMessage.trim();
    if (!message) return;
    setQuestionRunning(true);
    setQuestionError(null);
    try {
      const response = await apiPost<JevQuestionResult>("dev/jev-evaluation", {
        message,
        profile,
        catalogOverrides,
        catalogAdditions:
          candidateName.trim() && candidateDescription.trim()
            ? [
                {
                  name: candidateName.trim(),
                  description: candidateDescription.trim(),
                },
              ]
            : [],
      });
      if ("error" in response && typeof response.error === "string") {
        throw new Error(response.error);
      }
      setQuestionResult(response);
    } catch (cause: unknown) {
      setQuestionError(
        cause instanceof Error
          ? cause.message
          : "No se pudo probar la pregunta",
      );
    } finally {
      setQuestionRunning(false);
    }
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-sm">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-row gap-4 items-center">
          <h2 className="font-serif text-xl text-white">Evaluación de Jev</h2>
          <p className="text-xs text-slate-400">
            Catálogo: {result?.toolCount ?? "-"} herramientas · Umbral:{" "}
            {result?.threshold ?? 0.7}
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={() => void runEvaluation()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          <Play size={14} />
          {running ? "Ejecutando..." : "Ejecutar"}
        </button>
      </header>

      <div className="mb-4 grid gap-2 rounded-lg border border-slate-700 bg-slate-950 p-3 md:grid-cols-[1fr_2fr]">
        <input
          value={candidateName}
          onChange={(event) => onCandidateNameChange(event.target.value)}
          placeholder="Nombre de tool candidata"
          className="rounded border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-100 placeholder:text-slate-500"
        />
        <input
          value={manualMessage}
          onChange={(event) => setManualMessage(event.target.value)}
          placeholder="Pregunta manual para Jev, por ejemplo: evolución mensual del tercer trimestre de cliente-vivo"
          className="min-w-0 flex-1 resize-y rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
        />
      </div>

      <div className="mb-4 flex gap-2 rounded-lg border border-cyan-900 bg-slate-950 p-3">
        <textarea
          value={candidateDescription}
          onChange={(event) => onCandidateDescriptionChange(event.target.value)}
          rows={2}
          placeholder="Descripción experimental para Jev"
          className="min-w-0 flex-1 resize-y rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
        />
        <button
          type="button"
          disabled={questionRunning || !manualMessage.trim()}
          onClick={() => void runQuestion()}
          className="self-end rounded-lg bg-cyan-700 px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {questionRunning ? "Probando..." : "Probar pregunta"}
        </button>
      </div>
      {questionError ? (
        <p className="mb-3 rounded-lg bg-red-950/60 p-3 text-sm text-red-300">
          {questionError}
        </p>
      ) : null}
      {questionResult ? (
        <div className="mb-4 rounded-lg border border-cyan-900 bg-slate-950 p-3 text-xs">
          <p className="mb-2 text-slate-400">
            Pregunta:{" "}
            <span className="text-slate-100">{questionResult.message}</span>
          </p>
          <div className="grid gap-2 md:grid-cols-4">
            <span>
              Primera:{" "}
              <strong className="text-cyan-300">
                {questionResult.primaryStep}
              </strong>
            </span>
            <span>
              Confianza:{" "}
              <strong
                className={confidenceClass(questionResult.primaryConfidence)}
              >
                {questionResult.primaryConfidence.toFixed(2)}
              </strong>
            </span>
            <span>
              Siguiente:{" "}
              <strong className="text-slate-100">
                {questionResult.nextStep ?? "ninguno"}
              </strong>
            </span>
            <span>
              Candidata:{" "}
              <strong className="text-cyan-300">
                {candidateName.trim()
                  ? (
                      questionResult.primaryProbabilities[
                        candidateName.trim()
                      ] ?? 0
                    ).toFixed(2)
                  : "-"}
              </strong>
            </span>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="mb-3 rounded-lg bg-red-950/60 p-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}
      {result ? (
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="mb-3 flex flex-wrap gap-3 text-xs text-slate-400">
            <span>Modelo: {result.model}</span>
            <span>Fallos: {result.failures}</span>
          </div>
          <button
            type="button"
            onClick={() => setEditCases((value) => !value)}
            className="mb-3 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:border-cyan-700 hover:text-white"
            aria-expanded={editCases}
          >
            {editCases
              ? "Ocultar edición de casos"
              : "Editar preguntas del benchmark"}
          </button>
          {editCases ? (
            <div className="mb-3 rounded-lg border border-amber-900 bg-slate-950 p-3">
              <p className="mb-2 text-xs text-amber-300">
                Edita los casos y vuelve a ejecutar. Los cambios solo afectan
                esta evaluación.
              </p>
              <div className="flex flex-col gap-2">
                {draftCases.map((testCase, index) => (
                  <div
                    key={`${testCase.name}-${index}`}
                    className="grid gap-2 md:grid-cols-[1fr_2fr_10rem]"
                  >
                    <input
                      value={testCase.name}
                      onChange={(event) =>
                        setDraftCases((previous) =>
                          previous.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, name: event.target.value }
                              : item,
                          ),
                        )
                      }
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      aria-label={`Nombre del caso ${index + 1}`}
                    />
                    <input
                      value={testCase.message}
                      onChange={(event) =>
                        setDraftCases((previous) =>
                          previous.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, message: event.target.value }
                              : item,
                          ),
                        )
                      }
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      aria-label={`Pregunta del caso ${index + 1}`}
                    />
                    <input
                      value={testCase.expected}
                      onChange={(event) =>
                        setDraftCases((previous) =>
                          previous.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, expected: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="tool, clarify o none"
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                      aria-label={`Resultado esperado del caso ${index + 1}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="overflow-x-auto rounded-lg border border-slate-700">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-slate-800 text-slate-400">
                <tr>
                  <th className="px-3 py-2">Caso</th>
                  <th className="px-3 py-2">Primera herramienta</th>
                  <th className="px-3 py-2">Confianza</th>
                  <th className="px-3 py-2">Siguiente</th>
                  {candidateName.trim() ? (
                    <th className="px-3 py-2">Candidata</th>
                  ) : null}
                  <th className="px-3 py-2">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {result.cases.map((testCase) => (
                  <tr
                    key={testCase.name}
                    className="border-t border-slate-700 align-top"
                  >
                    <td className="max-w-xs px-3 py-2">
                      <div className="font-medium text-slate-100">
                        {testCase.name}
                      </div>
                      <div className="mt-1 text-slate-400">
                        {testCase.message}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-100">
                      {testCase.primaryStep}
                    </td>
                    <td
                      className={`px-3 py-2 font-medium ${confidenceClass(testCase.primaryConfidence)}`}
                    >
                      {testCase.primaryConfidence.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-slate-100">
                      {testCase.nextStep ?? "ninguno"}
                    </td>
                    {candidateName.trim() ? (
                      <td className="px-3 py-2 text-cyan-300">
                        {(
                          testCase.primaryProbabilities[candidateName.trim()] ??
                          0
                        ).toFixed(2)}
                        {testCase.primaryStep === candidateName.trim()
                          ? " · SELECCIONADA"
                          : ""}
                      </td>
                    ) : null}
                    <td className="px-3 py-2">
                      <span
                        className={
                          testCase.pass ? "text-emerald-700" : "text-red-700"
                        }
                      >
                        {testCase.pass ? "PASS" : "FAIL"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-400">
          Ejecuta el benchmark para ver las probabilidades y decisiones de Jev.
        </p>
      )}
    </section>
  );
};
