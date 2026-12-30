import { useState } from "react";
import { emptyForm } from "../shared";
import type { Expense, ExpenseForm } from "../types";

export type ReviewNoteAction = "RECHAZADO" | "ANULADO";

export function useExpenseReviewForm() {
  const [createForm, setCreateForm] = useState<ExpenseForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<ExpenseForm>(emptyForm);
  const [noteFor, setNoteFor] = useState<{ id: number; action: ReviewNoteAction } | null>(null);
  const [note, setNote] = useState("");

  function startEdit(expense: Expense) {
    setEditingId(expense.id);
    setEditForm({
      fecha: expense.fecha,
      amount: (expense.importe_cents / 100).toFixed(2).replace(".", ","),
      tasa_btw: expense.tasa_btw,
      concepto: expense.concepto,
      categoria_id: expense.categoria_id ?? "",
      con_soporte: expense.con_soporte ?? false,
    });
  }

  function clearNote() {
    setNoteFor(null);
    setNote("");
  }

  return {
    createForm,
    setCreateForm,
    editingId,
    setEditingId,
    editForm,
    setEditForm,
    noteFor,
    setNoteFor,
    note,
    setNote,
    startEdit,
    clearNote,
  };
}
