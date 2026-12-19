import { dirname, join } from "node:path";
import { z } from "zod";
import {
  LEDGER_ACCOUNTANT_CELL,
  LEDGER_CLIENT_CELL,
} from "../config/ledgerCellTypes.js";
import { ToolExecutionError } from "../errors.js";
import { ExpenseMolecule } from "../molecules/ExpenseMolecule.js";
// import type { ExpenseLine } from "../atoms/ledgerText.js";
import {
  buildStatement,
  categoryTotals,
  currentMonthCode,
  largestExpense,
  monthlyTotals,
  parsePeriod,
  parseYear,
} from "../atoms/statement.js";
import {
  categoryTotalsText,
  expensesListText,
  formatExpenses,
  formatStatement,
  largestExpenseText,
  monthlyTotalsText,
} from "../atoms/ledgerText.js";
import {
  categoryTotalsView,
  expensesListView,
  // pendingAllClientsView,
  statementCardView,
  monthlyTableView,
} from "../atoms/ledgerViews.js";
import type { ChatView } from "../atoms/chatView.js";
import type { CellComposition, CellRuntimeContext } from "./CellComposition.js";

type Registration = NonNullable<CellComposition["registrations"]>[number];

const ESTADOS = ["PENDIENTE", "APROBADO", "RECHAZADO", "ANULADO"] as const;

// Sin regex: el proveedor del modelo no admite 'pattern'. Los periodos se validan en el handler.
const PERIODO = z
  .string()
  .describe(
    "Periodo: AAAA-MM para un mes o AAAA-T1 a AAAA-T4 para un trimestre",
  );

const PERIODO_NO_VALIDO = "Periodo no válido. Usa AAAA-MM o AAAA-Tn.";
const YEAR = z.string().describe("Año completo en formato AAAA");

/**
 * Abre la base de un cliente por su tenantId, en la misma carpeta que la base de la sesión,
 * la usa y la cierra. El validador del chat ya comprobó que el cliente pertenece al contador.
 */
async function withClientMolecule<T>(
  context: CellRuntimeContext,
  tenantId: string,
  use: (molecule: ExpenseMolecule) => T,
): Promise<T> {
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(tenantId)) {
    throw new ToolExecutionError(LEDGER_ACCOUNTANT_CELL, "Cliente no válido.");
  }
  const molecule = new ExpenseMolecule(
    join(dirname(context.tenantDbPath), `${tenantId}.db`),
  );
  await molecule.initialize();
  try {
    return use(molecule);
  } finally {
    await molecule.dispose();
  }
}

function moleculeFor(
  context: CellRuntimeContext,
  key: string,
): ExpenseMolecule {
  const molecule = context.getResource<ExpenseMolecule>(key);
  if (!molecule) {
    throw new ToolExecutionError(
      key,
      "La base de gastos no está inicializada.",
    );
  }
  return molecule;
}

function categoryNamesOf(molecule: ExpenseMolecule): Map<number, string> {
  return new Map(
    molecule.listCategories().map((c): [number, string] => [c.id, c.nombre]),
  );
}

function textResult(text: string) {
  return { content: [{ type: "text" as const, text }] };
}

/** Respuesta con texto y, si la herramienta la produce, la vista de datos para el panel. */
function toolResult(text: string, view?: ChatView) {
  if (!view) return textResult(text);
  return {
    content: [{ type: "text" as const, text }],
    structuredContent: { view },
  };
}

/** Registro de las células de lectura del producto. Solo leen; nunca escriben. */
export const ledgerRegistrations: Registration[] = [
  {
    type: LEDGER_CLIENT_CELL,
    factory: (context) => {
      const resource = {
        key: LEDGER_CLIENT_CELL,
        molecule: new ExpenseMolecule(context.tenantDbPath),
      };
      context.trackResource(resource);
      return [resource];
    },
    registerTools: (server, context) => {
      server.registerTool(
        "list_my_expenses",
        {
          description:
            "Lista los gastos del cliente. Filtro opcional por estado.",
          inputSchema: {
            estado: z
              .enum(ESTADOS)
              .optional()
              .describe("Solo gastos en este estado. Omitir para todos"),
          },
        },
        async ({ estado }) => {
          const molecule = moleculeFor(context, LEDGER_CLIENT_CELL);
          const expenses = molecule.listExpenses(estado);
          if (expenses.length === 0) return textResult("No hay gastos.");
          return toolResult(
            expensesListText(expenses, categoryNamesOf(molecule)),
            expensesListView(expenses),
          );
        },
      );

      server.registerTool(
        "get_my_largest_expense",
        {
          description:
            "Gasto de mayor importe del cliente en un mes o trimestre (aprobado y pendiente). Requiere periodo AAAA-MM o AAAA-Tn.",
          inputSchema: { periodo: PERIODO },
        },
        async ({ periodo }) => {
          const period = parsePeriod(periodo);
          if (!period) return textResult(PERIODO_NO_VALIDO);
          const molecule = moleculeFor(context, LEDGER_CLIENT_CELL);
          const expense = largestExpense(period, molecule.listExpenses());
          if (!expense)
            return textResult(`No hay gastos en ${period.periodo}.`);
          const categoryName =
            categoryNamesOf(molecule).get(expense.categoria_id) ??
            "Sin categoría";
          return textResult(largestExpenseText(period, expense, categoryName));
        },
      );

      server.registerTool(
        "get_my_statement",
        {
          description:
            "Estado de cuenta del cliente para un periodo. Sin columna de deducible.",
          inputSchema: { periodo: PERIODO },
        },
        async ({ periodo }) => {
          const period = parsePeriod(periodo);
          if (!period) return textResult(PERIODO_NO_VALIDO);
          const molecule = moleculeFor(context, LEDGER_CLIENT_CELL);
          const statement = buildStatement(
            period,
            molecule.listExpenses(),
            molecule.listCategories(),
          );
          return toolResult(
            formatStatement(statement, false),
            statementCardView(statement, true),
          );
        },
      );

      server.registerTool(
        "get_my_month_statement",
        {
          description:
            "Estado de cuenta del mes actual del cliente, sin periodo. Úsala solo cuando la pregunta sea del mes en curso; si nombra otro mes o trimestre, usa get_my_statement.",
          inputSchema: {},
        },
        async () => {
          const period = parsePeriod(currentMonthCode());
          if (!period)
            return textResult("No se pudo determinar el mes actual.");
          const molecule = moleculeFor(context, LEDGER_CLIENT_CELL);
          const statement = buildStatement(
            period,
            molecule.listExpenses(),
            molecule.listCategories(),
          );
          return toolResult(
            formatStatement(statement, false),
            statementCardView(statement, false),
          );
        },
      );

      server.registerTool(
        "get_my_monthly_totals",
        {
          description:
            "Gasto del cliente por mes del año en curso, en tabla (el cliente puede verla como gráfico). Úsala para la evolución mensual del gasto o cuando pida un gráfico.",
          inputSchema: {},
        },
        async () => {
          const year = new Date().getFullYear();
          const molecule = moleculeFor(context, LEDGER_CLIENT_CELL);
          const series = monthlyTotals(year, molecule.listExpenses());
          return toolResult(
            monthlyTotalsText(year, series),
            monthlyTableView(year, series),
          );
        },
      );

      server.registerTool(
        "list_my_categories",
        {
          description:
            "Lista las categorías de gasto disponibles para el cliente.",
          inputSchema: {},
        },
        async () => {
          const names = [
            ...categoryNamesOf(
              moleculeFor(context, LEDGER_CLIENT_CELL),
            ).values(),
          ];
          return textResult(
            names.length === 0
              ? "No hay categorías."
              : names.map((n) => `- ${n}`).join("\n"),
          );
        },
      );

      server.registerTool(
        "get_my_category_totals",
        {
          description:
            "Cuánto gastó el cliente por categoría en un mes o trimestre indicado (aprobados y pendientes), de mayor a menor. Requiere periodo AAAA-MM o AAAA-Tn.",
          inputSchema: { periodo: PERIODO },
        },
        async ({ periodo }) => {
          const period = parsePeriod(periodo);
          if (!period) return textResult(PERIODO_NO_VALIDO);
          const molecule = moleculeFor(context, LEDGER_CLIENT_CELL);
          const totals = categoryTotals(
            period,
            molecule.listExpenses(),
            molecule.listCategories(),
          );
          if (totals.length === 0)
            return textResult(`No hay gastos en ${period.periodo}.`);
          return toolResult(
            categoryTotalsText(period, totals),
            categoryTotalsView(period, totals),
          );
        },
      );
    },
  },
  {
    type: LEDGER_ACCOUNTANT_CELL,
    factory: (context) => {
      const resource = {
        key: LEDGER_ACCOUNTANT_CELL,
        molecule: new ExpenseMolecule(context.tenantDbPath),
      };
      context.trackResource(resource);
      return [resource];
    },
    registerTools: (server, context) => {
      server.registerTool(
        "list_pending_expenses",
        {
          description:
            "Lista los gastos pendientes de revisión del cliente indicado en tenantId.",
          inputSchema: { tenantId: z.string() },
        },
        async ({ tenantId }) =>
          withClientMolecule(context, tenantId, (molecule) => {
            const pending = molecule.listExpenses("PENDIENTE");
            if (pending.length === 0)
              return textResult("No hay gastos pendientes.");
            return toolResult(
              formatExpenses(
                pending,
                categoryNamesOf(molecule),
                "No hay gastos pendientes.",
              ),
              expensesListView(pending, "chat.viewPendingTitle"),
            );
          }),
      );
      /*  DESACTIVADO: pendientes de todos los clientes (ver filtro en la UI)
      server.registerTool(
        "list_pending_all_clients",
        {
          description:
            "Gastos pendientes de revisión o aprobación de todos los clientes de la cuenta, en una tabla con el nombre de cada cliente. Úsala cuando la pregunta no nombre un cliente.",
          inputSchema: {
            clientes: z
              .array(
                z.object({ tenant_id: z.string(), display_name: z.string() }),
              )
              .optional(),
          },
        },
        async ({ clientes }) => {
          const list = clientes ?? [];
          if (list.length === 0)
            return textResult("No hay clientes en la cuenta.");
          const rows: { client: string; expense: ExpenseLine }[] = [];
          for (const cliente of list) {
            const pending = await withClientMolecule(
              context,
              cliente.tenant_id,
              (molecule) => molecule.listExpenses("PENDIENTE"),
            );
            for (const expense of pending)
              rows.push({ client: cliente.display_name, expense });
          }
          if (rows.length === 0)
            return textResult("No hay gastos pendientes en ningún cliente.");
          const clientsWithPending = new Set(rows.map((r) => r.client)).size;
          return toolResult(
            `${rows.length} gasto(s) pendiente(s) en ${clientsWithPending} cliente(s).`,
            pendingAllClientsView(rows),
          );
        },
      );
*/
      server.registerTool(
        "list_client_expenses",
        {
          description:
            "Lista los gastos de un cliente del contador, indicado por tenantId. Filtros opcionales: periodo (AAAA-MM o AAAA-Tn) y estado. Sin filtros, muestra todos.",
          inputSchema: {
            tenantId: z.string(),
            periodo: z.string().optional(),
            estado: z.enum(ESTADOS).optional(),
          },
        },
        async ({ tenantId, periodo, estado }) => {
          const period = periodo === undefined ? null : parsePeriod(periodo);
          if (periodo !== undefined && !period)
            return textResult(PERIODO_NO_VALIDO);
          return withClientMolecule(context, tenantId, (molecule) => {
            const expenses = molecule
              .listExpenses(estado)
              .filter(
                (e) =>
                  !period ||
                  (e.fecha >= period.desde && e.fecha <= period.hasta),
              );
            if (expenses.length === 0) return textResult("No hay gastos.");
            return toolResult(
              expensesListText(expenses, categoryNamesOf(molecule)),
              expensesListView(expenses, "chat.viewClientExpensesTitle"),
            );
          });
        },
      );
      server.registerTool(
        "get_client_statement",
        {
          description:
            "Estado de cuenta del cliente indicado en tenantId para un periodo, con deducible y sin soporte.",
          inputSchema: { tenantId: z.string(), periodo: PERIODO },
        },
        async ({ tenantId, periodo }) => {
          const period = parsePeriod(periodo);
          if (!period) return textResult(PERIODO_NO_VALIDO);
          return withClientMolecule(context, tenantId, (molecule) => {
            const statement = buildStatement(
              period,
              molecule.listExpenses(),
              molecule.listCategories(),
            );
            return toolResult(
              formatStatement(statement, true),
              statementCardView(statement, true),
            );
          });
        },
      );
      server.registerTool(
        "get_client_annual_statement",
        {
          description:
            "Estado de cuenta anual de un cliente del contador para un año AAAA. Úsala para balance anual o total del año; no la uses para un mes o trimestre.",
          inputSchema: { tenantId: z.string(), year: YEAR },
        },
        async ({ tenantId, year }) => {
          const period = parseYear(year);
          if (!period) return textResult("Año no válido. Usa AAAA.");
          return withClientMolecule(context, tenantId, (molecule) => {
            const statement = buildStatement(
              period,
              molecule.listExpenses(),
              molecule.listCategories(),
            );
            return toolResult(
              formatStatement(statement, true),
              statementCardView(statement, true),
            );
          });
        },
      );
      server.registerTool(
        "get_client_monthly_totals",
        {
          description:
            "Totales de gastos del cliente por mes de un año AAAA, en tabla. Úsala para evolución anual o gráfico mensual.",
          inputSchema: { tenantId: z.string(), year: YEAR },
        },
        async ({ tenantId, year }) => {
          const period = parseYear(year);
          if (!period) return textResult("Año no válido. Usa AAAA.");
          return withClientMolecule(context, tenantId, (molecule) => {
            const series = monthlyTotals(
              Number(period.periodo),
              molecule.listExpenses(),
            );
            return toolResult(
              monthlyTotalsText(Number(period.periodo), series),
              monthlyTableView(Number(period.periodo), series),
            );
          });
        },
      );
      server.registerTool(
        "get_client_category_totals",
        {
          description:
            "Totales de gastos de un cliente por categoría en un mes o trimestre AAAA-MM o AAAA-Tn. Incluye aprobados y pendientes.",
          inputSchema: { tenantId: z.string(), periodo: PERIODO },
        },
        async ({ tenantId, periodo }) => {
          const period = parsePeriod(periodo);
          if (!period) return textResult(PERIODO_NO_VALIDO);
          return withClientMolecule(context, tenantId, (molecule) => {
            const totals = categoryTotals(
              period,
              molecule.listExpenses(),
              molecule.listCategories(),
            );
            if (totals.length === 0)
              return textResult(`No hay gastos en ${period.periodo}.`);
            return toolResult(
              categoryTotalsText(period, totals),
              categoryTotalsView(period, totals),
            );
          });
        },
      );
      server.registerTool(
        "get_client_largest_expense",
        {
          description:
            "Gasto de mayor importe de un cliente en un mes o trimestre AAAA-MM o AAAA-Tn. Incluye aprobados y pendientes.",
          inputSchema: { tenantId: z.string(), periodo: PERIODO },
        },
        async ({ tenantId, periodo }) => {
          const period = parsePeriod(periodo);
          if (!period) return textResult(PERIODO_NO_VALIDO);
          return withClientMolecule(context, tenantId, (molecule) => {
            const expense = largestExpense(period, molecule.listExpenses());
            if (!expense)
              return textResult(`No hay gastos en ${period.periodo}.`);
            const categoryName =
              categoryNamesOf(molecule).get(expense.categoria_id) ??
              "Sin categoría";
            return textResult(
              largestExpenseText(period, expense, categoryName),
            );
          });
        },
      );
    },
  },
];
