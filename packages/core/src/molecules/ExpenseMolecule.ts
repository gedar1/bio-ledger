import Database from "better-sqlite3";
import { z } from "zod";
import { createLogger } from "../config/logger.js";
import type { IMolecule } from "./interfaces/IMolecule.js";
import {
  BTW_RATES,
  canAnnul,
  canClientModify,
  canDecide,
  validateRejectionNote,
  type BtwRate,
  type ExpenseCreator,
  type ExpenseState,
} from "../atoms/expenseRules.js";
import {
  canTransitionExpenseSupport,
  ExpenseSupportConfirmedDraftSchema,
  ExpenseSupportDraftSchema,
  ExpenseSupportStatusSchema,
  type ExpenseSupportConfirmedDraft,
  type ExpenseSupportDraft,
  type ExpenseSupportStatus,
  type ValidatedExpenseSupport,
} from "../atoms/expenseSupport.js";

const log = createLogger("ExpenseMolecule");

/** Categorías que se siembran al crear la base del cliente. La deducibilidad la confirma el contador. */
export const DEFAULT_CATEGORY_NAMES = [
  "Material de oficina",
  "Transporte",
  "Representación",
  "Seguros",
] as const;

export interface Category {
  id: number;
  nombre: string;
  /** null hasta que el contador confirme la deducibilidad. */
  deducible: boolean | null;
}

export interface Expense {
  id: number;
  fecha: string;
  importe_cents: number;
  tasa_btw: BtwRate;
  concepto: string;
  categoria_id: number;
  estado: ExpenseState;
  nota_rechazo: string | null;
  creado_por: ExpenseCreator;
  creado_en: string;
  revisado_por: string | null;
  revisado_en: string | null;
  referencia_archivo: string | null;
  /** Si el gasto tiene factura o recibo que lo respalde. */
  con_soporte: boolean;
  nota_anulacion: string | null;
  anulado_por: string | null;
  anulado_en: string | null;
  expense_support?: ExpenseSupport | null;
}

export interface ExpenseSupport {
  id: number;
  gasto_id: number;
  filename: string | null;
  mime_type: "image/png" | "image/jpeg";
  byte_size: number;
  width: number;
  height: number;
  sha256: string;
  uploaded_by: ExpenseCreator;
  uploaded_en: string;
  draft: ExpenseSupportDraft | null;
  status: ExpenseSupportStatus;
  extraction_error: string | null;
  confirmed_by: string | null;
  confirmed_en: string | null;
}

export interface ExpenseSupportOriginal {
  support: ExpenseSupport;
  bytes: Buffer;
}

/**
 * Datos de un gasto. El importe incluye el BTW, como aparece en el recibo, y va en céntimos.
 * `con_soporte` no se marca salvo que el cliente lo indique.
 */
export const ExpenseInputSchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "fecha en formato AAAA-MM-DD"),
  importe_cents: z.number().int().positive(),
  tasa_btw: z.union([
    z.literal(BTW_RATES[0]),
    z.literal(BTW_RATES[1]),
    z.literal(BTW_RATES[2]),
  ]),
  concepto: z.string().trim().min(1).max(200),
  categoria_id: z.number().int().positive(),
  referencia_archivo: z.string().max(500).nullable().optional(),
  con_soporte: z.boolean().optional(),
});
export type ExpenseInput = z.infer<typeof ExpenseInputSchema>;

/** Error de negocio con código, para que la ruta responda el estado HTTP correcto. */
export class ExpenseRuleError extends Error {
  constructor(
    readonly code: "NOT_FOUND" | "NOT_ALLOWED" | "VALIDATION",
    message: string,
  ) {
    super(message);
    this.name = "ExpenseRuleError";
  }
}

/** Definición completa de la tabla de gastos. Usada al crear y al reconstruir la tabla. */
const GASTOS_DDL = `
  CREATE TABLE gastos (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha              TEXT    NOT NULL,
    importe_cents      INTEGER NOT NULL CHECK(importe_cents > 0),
    tasa_btw           INTEGER NOT NULL CHECK(tasa_btw IN (0, 9, 21)),
    concepto           TEXT    NOT NULL,
    categoria_id       INTEGER NOT NULL REFERENCES categorias(id),
    estado             TEXT    NOT NULL DEFAULT 'PENDIENTE'
                       CHECK(estado IN ('PENDIENTE', 'APROBADO', 'RECHAZADO', 'ANULADO')),
    nota_rechazo       TEXT    DEFAULT NULL,
    creado_por         TEXT    NOT NULL CHECK(creado_por IN ('ACCOUNTANT', 'CLIENT')),
    creado_en          TEXT    NOT NULL DEFAULT (datetime('now')),
    revisado_por       TEXT    DEFAULT NULL,
    revisado_en        TEXT    DEFAULT NULL,
    referencia_archivo TEXT    DEFAULT NULL,
    con_soporte        INTEGER NOT NULL DEFAULT 0 CHECK(con_soporte IN (0, 1)),
    nota_anulacion     TEXT    DEFAULT NULL,
    anulado_por        TEXT    DEFAULT NULL,
    anulado_en         TEXT    DEFAULT NULL
  )
`;

const GASTO_SOPORTES_DDL = `
  CREATE TABLE IF NOT EXISTS gasto_soportes (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    gasto_id           INTEGER NOT NULL REFERENCES gastos(id),
    original_bytes     BLOB    NOT NULL,
    filename           TEXT    DEFAULT NULL,
    mime_type          TEXT    NOT NULL CHECK(mime_type IN ('image/png', 'image/jpeg')),
    byte_size          INTEGER NOT NULL CHECK(byte_size > 0),
    width              INTEGER NOT NULL CHECK(width > 0),
    height             INTEGER NOT NULL CHECK(height > 0),
    sha256             TEXT    NOT NULL,
    uploaded_by        TEXT    NOT NULL CHECK(uploaded_by IN ('ACCOUNTANT', 'CLIENT')),
    uploaded_en        TEXT    NOT NULL DEFAULT (datetime('now')),
    draft_json         TEXT    DEFAULT NULL,
    status             TEXT    NOT NULL DEFAULT 'UPLOADED'
                       CHECK(status IN ('UPLOADED', 'EXTRACTION_UNAVAILABLE', 'DRAFT_READY', 'CONFIRMED')),
    extraction_error   TEXT    DEFAULT NULL,
    confirmed_by       TEXT    DEFAULT NULL,
    confirmed_en       TEXT    DEFAULT NULL
  )
`;

const GASTOS_COLUMNS =
  "id, fecha, importe_cents, tasa_btw, concepto, categoria_id, estado, nota_rechazo, creado_por, creado_en, revisado_por, revisado_en, referencia_archivo, con_soporte";

interface ExpenseRow extends Omit<Expense, "con_soporte"> {
  con_soporte: number;
}

function toExpense(row: ExpenseRow): Expense {
  return { ...row, con_soporte: row.con_soporte === 1 };
}

interface ExpenseSupportRow {
  id: number;
  gasto_id: number;
  original_bytes: Buffer;
  filename: string | null;
  mime_type: "image/png" | "image/jpeg";
  byte_size: number;
  width: number;
  height: number;
  sha256: string;
  uploaded_by: ExpenseCreator;
  uploaded_en: string;
  draft_json: string | null;
  status: ExpenseSupportStatus;
  extraction_error: string | null;
  confirmed_by: string | null;
  confirmed_en: string | null;
}

function toExpenseSupport(row: ExpenseSupportRow): ExpenseSupport {
  return {
    id: row.id,
    gasto_id: row.gasto_id,
    filename: row.filename,
    mime_type: row.mime_type,
    byte_size: row.byte_size,
    width: row.width,
    height: row.height,
    sha256: row.sha256,
    uploaded_by: row.uploaded_by,
    uploaded_en: row.uploaded_en,
    draft: row.draft_json
      ? ExpenseSupportDraftSchema.parse(JSON.parse(row.draft_json))
      : null,
    status: ExpenseSupportStatusSchema.parse(row.status),
    extraction_error: row.extraction_error,
    confirmed_by: row.confirmed_by,
    confirmed_en: row.confirmed_en,
  };
}

/**
 * Gastos y categorías de un cliente. Cada cliente tiene su propia base SQLite,
 * así que una instancia solo ve los datos de su tenant.
 */
export class ExpenseMolecule implements IMolecule {
  readonly name = "expenses";
  readonly version = "1.0.0";

  private db!: Database.Database;

  constructor(private readonly dbPath: string) {}

  async initialize(): Promise<void> {
    this.db = new Database(this.dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.initSchema();
    log.debug({ path: this.dbPath }, "ExpenseMolecule inicializada");
  }

  async dispose(): Promise<void> {
    this.db?.close();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS categorias (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre     TEXT    NOT NULL UNIQUE,
        deducible  INTEGER DEFAULT NULL CHECK(deducible IN (0, 1) OR deducible IS NULL),
        creado_en  TEXT    NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const tableSql = this.db
      .prepare(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'gastos'",
      )
      .get() as { sql: string } | undefined;

    if (!tableSql) {
      this.db.exec(GASTOS_DDL);
    } else {
      this.migrateGastos(tableSql.sql);
    }
    this.db.exec(GASTO_SOPORTES_DDL);
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_gasto_soportes_gasto ON gasto_soportes(gasto_id)",
    );
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_gastos_estado ON gastos(estado)",
    );

    const count = this.db
      .prepare("SELECT COUNT(*) AS n FROM categorias")
      .get() as { n: number };
    if (count.n === 0) {
      const insert = this.db.prepare(
        "INSERT INTO categorias (nombre) VALUES (?)",
      );
      for (const nombre of DEFAULT_CATEGORY_NAMES) insert.run(nombre);
    }
  }

  /**
   * Bases creadas con una versión anterior. SQLite no cambia un CHECK con ALTER, así que
   * la tabla se reconstruye y se copian las filas. Sin soporte por defecto: hasta confirmarlo, no es deducible.
   */
  private migrateGastos(currentSql: string): void {
    const columns = this.db
      .prepare("PRAGMA table_info(gastos)")
      .all() as Array<{ name: string }>;
    const hasExpanded =
      currentSql.includes("'ANULADO'") &&
      columns.some((c) => c.name === "anulado_en");
    if (hasExpanded) return;

    this.db.transaction(() => {
      this.db.exec("ALTER TABLE gastos RENAME TO gastos_previo");
      this.db.exec(GASTOS_DDL);
      const previous = this.db
        .prepare("PRAGMA table_info(gastos_previo)")
        .all() as Array<{ name: string }>;
      const hasSupport = previous.some((c) => c.name === "con_soporte");
      this.db.exec(
        `INSERT INTO gastos (${GASTOS_COLUMNS})
         SELECT ${GASTOS_COLUMNS.split(", ")
           .map((c) => (c === "con_soporte" && !hasSupport ? "0" : c))
           .join(", ")}
         FROM gastos_previo`,
      );
      this.db.exec("DROP TABLE gastos_previo");
    })();
    log.info("Migración: tabla gastos reconstruida con estado ANULADO");
  }

  listExpenseSupports(expenseId: number): ExpenseSupport[] {
    this.requireExpense(expenseId);
    const rows = this.db
      .prepare("SELECT * FROM gasto_soportes WHERE gasto_id = ? ORDER BY id")
      .all(expenseId) as ExpenseSupportRow[];
    return rows.map(toExpenseSupport);
  }

  getExpenseSupport(supportId: number): ExpenseSupport | null {
    const row = this.db
      .prepare("SELECT * FROM gasto_soportes WHERE id = ?")
      .get(supportId) as ExpenseSupportRow | undefined;
    return row ? toExpenseSupport(row) : null;
  }

  getExpenseSupportOriginal(supportId: number): ExpenseSupportOriginal | null {
    const row = this.db
      .prepare("SELECT * FROM gasto_soportes WHERE id = ?")
      .get(supportId) as ExpenseSupportRow | undefined;
    return row
      ? {
          support: toExpenseSupport(row),
          bytes: Buffer.from(row.original_bytes),
        }
      : null;
  }

  createExpenseSupport(
    expenseId: number,
    validated: ValidatedExpenseSupport,
    uploadedBy: ExpenseCreator,
    filename?: string,
  ): ExpenseSupport {
    const expense = this.requireExpense(expenseId);
    if (expense.estado !== "PENDIENTE") {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "Solo se puede adjuntar soporte a un gasto pendiente",
      );
    }
    const support = this.db.transaction(() => {
      const info = this.db
        .prepare(
          `INSERT INTO gasto_soportes
          (gasto_id, original_bytes, filename, mime_type, byte_size, width, height, sha256, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          expenseId,
          validated.bytes,
          filename ?? null,
          validated.mimeType,
          validated.byteSize,
          validated.width,
          validated.height,
          validated.sha256,
          uploadedBy,
        );
      this.db
        .prepare(
          "UPDATE gastos SET con_soporte = 1 WHERE id = ? AND estado = 'PENDIENTE'",
        )
        .run(expenseId);
      return this.db
        .prepare("SELECT * FROM gasto_soportes WHERE id = ?")
        .get(Number(info.lastInsertRowid)) as ExpenseSupportRow;
    })();
    return toExpenseSupport(support);
  }

  markExpenseSupportExtractionUnavailable(
    supportId: number,
    errorCode: string,
  ): ExpenseSupport {
    const current = this.requireExpenseSupport(supportId);
    if (
      !canTransitionExpenseSupport(current.status, "EXTRACTION_UNAVAILABLE")
    ) {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "El soporte ya no puede iniciar una extracción",
      );
    }
    this.db
      .prepare(
        "UPDATE gasto_soportes SET status = 'EXTRACTION_UNAVAILABLE', extraction_error = ? WHERE id = ? AND status = 'UPLOADED'",
      )
      .run(errorCode, supportId);
    return this.requireExpenseSupport(supportId);
  }

  saveExpenseSupportDraft(
    supportId: number,
    draft: ExpenseSupportDraft,
  ): ExpenseSupport {
    const current = this.requireExpenseSupport(supportId);
    if (!canTransitionExpenseSupport(current.status, "DRAFT_READY")) {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "El soporte no admite otro borrador",
      );
    }
    const validDraft = ExpenseSupportDraftSchema.parse(draft);
    this.db
      .prepare(
        "UPDATE gasto_soportes SET status = 'DRAFT_READY', draft_json = ?, extraction_error = NULL WHERE id = ? AND status = 'UPLOADED'",
      )
      .run(JSON.stringify(validDraft), supportId);
    return this.requireExpenseSupport(supportId);
  }

  confirmExpenseSupport(
    supportId: number,
    confirmer: string,
    reviewedDraft?: ExpenseSupportConfirmedDraft,
  ): { support: ExpenseSupport; expense: Expense } {
    const current = this.requireExpenseSupport(supportId);
    if (current.status !== "DRAFT_READY" || !current.draft) {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "El soporte no tiene un borrador listo para confirmar",
      );
    }
    const expense = this.requireExpense(current.gasto_id);
    if (expense.estado !== "PENDIENTE") {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "Solo se puede confirmar soporte de un gasto pendiente",
      );
    }
    const draft = reviewedDraft
      ? ExpenseSupportConfirmedDraftSchema.parse(reviewedDraft)
      : current.draft;
    this.assertCategoryExists(draft.categoria_id ?? expense.categoria_id);
    this.db.transaction(() => {
      const fields: string[] = [];
      const values: Array<string | number> = [];
      if (draft.fecha !== null) {
        fields.push("fecha = ?");
        values.push(draft.fecha);
      }
      if (draft.importe_cents !== null) {
        fields.push("importe_cents = ?");
        values.push(draft.importe_cents);
      }
      if (draft.tasa_btw !== null) {
        fields.push("tasa_btw = ?");
        values.push(draft.tasa_btw);
      }
      if (draft.concepto !== null) {
        fields.push("concepto = ?");
        values.push(draft.concepto);
      }
      if (draft.categoria_id !== null) {
        fields.push("categoria_id = ?");
        values.push(draft.categoria_id);
      }
      if (fields.length > 0) {
        this.db
          .prepare(
            `UPDATE gastos SET ${fields.join(", ")} WHERE id = ? AND estado = 'PENDIENTE'`,
          )
          .run(...values, expense.id);
      }
      const confirmation = this.db
        .prepare(
          "UPDATE gasto_soportes SET draft_json = ?, status = 'CONFIRMED', confirmed_by = ?, confirmed_en = datetime('now') WHERE id = ? AND status = 'DRAFT_READY'",
        )
        .run(JSON.stringify(draft), confirmer, supportId);
      if (confirmation.changes !== 1) {
        throw new ExpenseRuleError(
          "NOT_ALLOWED",
          "El soporte ya no está listo para confirmar",
        );
      }
    })();
    return {
      support: this.requireExpenseSupport(supportId),
      expense: this.requireExpense(expense.id),
    };
  }

  private requireExpenseSupport(supportId: number): ExpenseSupport {
    const support = this.getExpenseSupport(supportId);
    if (!support)
      throw new ExpenseRuleError("NOT_FOUND", "Soporte no encontrado");
    return support;
  }

  private hasUnconfirmedSupport(expenseId: number): boolean {
    const row = this.db
      .prepare(
        "SELECT 1 FROM gasto_soportes WHERE gasto_id = ? AND status <> 'CONFIRMED' LIMIT 1",
      )
      .get(expenseId);
    return row !== undefined;
  }

  listCategories(): Category[] {
    const rows = this.db
      .prepare("SELECT id, nombre, deducible FROM categorias ORDER BY nombre")
      .all() as Array<{ id: number; nombre: string; deducible: number | null }>;
    return rows.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      deducible: r.deducible === null ? null : r.deducible === 1,
    }));
  }

  /** El contador confirma o cambia la deducibilidad de una categoría. */
  setCategoryDeducible(categoryId: number, deducible: boolean): void {
    const info = this.db
      .prepare("UPDATE categorias SET deducible = ? WHERE id = ?")
      .run(deducible ? 1 : 0, categoryId);
    if (info.changes === 0) {
      throw new ExpenseRuleError("NOT_FOUND", "Categoría no encontrada");
    }
  }

  listExpenses(estado?: ExpenseState): Expense[] {
    const rows = (
      estado
        ? this.db
            .prepare(
              "SELECT * FROM gastos WHERE estado = ? ORDER BY fecha DESC, id DESC",
            )
            .all(estado)
        : this.db
            .prepare("SELECT * FROM gastos ORDER BY fecha DESC, id DESC")
            .all()
    ) as ExpenseRow[];
    return rows.map((row) => ({
      ...toExpense(row),
      expense_support: this.latestExpenseSupport(row.id),
    }));
  }

  private latestExpenseSupport(expenseId: number): ExpenseSupport | null {
    const row = this.db
      .prepare(
        "SELECT * FROM gasto_soportes WHERE gasto_id = ? ORDER BY id DESC LIMIT 1",
      )
      .get(expenseId) as ExpenseSupportRow | undefined;
    return row ? toExpenseSupport(row) : null;
  }

  getExpense(id: number): Expense | null {
    const row = this.db.prepare("SELECT * FROM gastos WHERE id = ?").get(id) as
      | ExpenseRow
      | undefined;
    return row ? toExpense(row) : null;
  }

  /** Alta de un gasto. El creador lo marca el servidor, no el cuerpo de la petición. */
  createExpense(input: ExpenseInput, creator: ExpenseCreator): Expense {
    const data = ExpenseInputSchema.parse(input);
    this.assertCategoryExists(data.categoria_id);
    const info = this.db
      .prepare(
        `INSERT INTO gastos (fecha, importe_cents, tasa_btw, concepto, categoria_id, creado_por, referencia_archivo, con_soporte)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        data.fecha,
        data.importe_cents,
        data.tasa_btw,
        data.concepto,
        data.categoria_id,
        creator,
        data.referencia_archivo ?? null,
        data.con_soporte ? 1 : 0,
      );
    return this.requireExpense(Number(info.lastInsertRowid));
  }

  /** Edición por el cliente. Solo gastos propios y pendientes. */
  updateExpenseByClient(id: number, input: ExpenseInput): Expense {
    const current = this.requireExpense(id);
    if (!canClientModify(current.estado, current.creado_por)) {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "Solo puedes editar tus gastos pendientes",
      );
    }
    return this.writeExpenseFields(id, input);
  }

  /** Corrección por el contador antes de decidir: tasa, importe, categoría o soporte. */
  updateExpenseByAccountant(id: number, input: ExpenseInput): Expense {
    const current = this.requireExpense(id);
    if (!canDecide(current.estado)) {
      throw new ExpenseRuleError("NOT_ALLOWED", "Este gasto ya fue decidido");
    }
    return this.writeExpenseFields(id, input);
  }

  private writeExpenseFields(id: number, input: ExpenseInput): Expense {
    const data = ExpenseInputSchema.parse(input);
    this.assertCategoryExists(data.categoria_id);
    this.db
      .prepare(
        `UPDATE gastos SET fecha = ?, importe_cents = ?, tasa_btw = ?, concepto = ?,
           categoria_id = ?, referencia_archivo = ?, con_soporte = ?
         WHERE id = ? AND estado = 'PENDIENTE'`,
      )
      .run(
        data.fecha,
        data.importe_cents,
        data.tasa_btw,
        data.concepto,
        data.categoria_id,
        data.referencia_archivo ?? null,
        data.con_soporte ? 1 : 0,
        id,
      );
    return this.requireExpense(id);
  }

  /**
   * Aprueba o rechaza un gasto pendiente. El rechazo exige nota. Una decisión es final.
   */
  decideExpense(
    id: number,
    decision: "APROBADO" | "RECHAZADO",
    reviewer: string,
    note?: string,
  ): Expense {
    const current = this.requireExpense(id);
    if (!canDecide(current.estado)) {
      throw new ExpenseRuleError("NOT_ALLOWED", "Este gasto ya fue decidido");
    }
    if (decision === "APROBADO" && !current.con_soporte) {
      throw new ExpenseRuleError(
        "VALIDATION",
        "No se puede aprobar un gasto sin soporte",
      );
    }
    if (decision === "APROBADO" && this.hasUnconfirmedSupport(id)) {
      throw new ExpenseRuleError(
        "VALIDATION",
        "No se puede aprobar un gasto con soporte pendiente de confirmación",
      );
    }
    let nota: string | null = null;
    if (decision === "RECHAZADO") {
      const error = validateRejectionNote(note);
      if (error) throw new ExpenseRuleError("VALIDATION", error);
      nota = (note ?? "").trim();
    }
    this.db
      .prepare(
        `UPDATE gastos SET estado = ?, nota_rechazo = ?, revisado_por = ?, revisado_en = datetime('now')
         WHERE id = ? AND estado = 'PENDIENTE'`,
      )
      .run(decision, nota, reviewer, id);
    return this.requireExpense(id);
  }

  /**
   * Anula un gasto aprobado. Exige nota. El gasto deja de sumar en el estado de cuenta,
   * pero sigue visible con su motivo. Si hace falta, se registra de nuevo como gasto nuevo.
   */
  annulExpense(id: number, reviewer: string, note: string): Expense {
    const current = this.requireExpense(id);
    if (!canAnnul(current.estado)) {
      throw new ExpenseRuleError(
        "NOT_ALLOWED",
        "Solo se pueden anular gastos aprobados",
      );
    }
    const error = validateRejectionNote(note);
    if (error)
      throw new ExpenseRuleError(
        "VALIDATION",
        error.replace("rechazo", "anulación"),
      );
    this.db
      .prepare(
        `UPDATE gastos SET estado = 'ANULADO', nota_anulacion = ?, anulado_por = ?, anulado_en = datetime('now')
         WHERE id = ? AND estado = 'APROBADO'`,
      )
      .run(note.trim(), reviewer, id);
    return this.requireExpense(id);
  }

  private requireExpense(id: number): Expense {
    const expense = this.getExpense(id);
    if (!expense)
      throw new ExpenseRuleError("NOT_FOUND", "Gasto no encontrado");
    return expense;
  }

  private assertCategoryExists(categoryId: number): void {
    const row = this.db
      .prepare("SELECT 1 FROM categorias WHERE id = ?")
      .get(categoryId);
    if (!row)
      throw new ExpenseRuleError("VALIDATION", "Categoría no encontrada");
  }
}
