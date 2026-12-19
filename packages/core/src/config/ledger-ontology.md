# Ledger domain ontology

Use these definitions whenever you explain expenses, statements or balances.

## Entities

- **Expense**: a business cost recorded for one client. Its amount includes VAT.
- **Category**: the business classification assigned to an expense.
- **Support**: an invoice or receipt attached to an expense.
- **Period**: a calendar month (`YYYY-MM`) or quarter (`YYYY-Tn`).
- **Statement / balance**: the official accounting summary for a period.

## Expense states

- **PENDING**: recorded but not reviewed yet. It is shown separately and does not count in the official approved balance.
- **APPROVED**: reviewed and accepted. It counts in the official balance.
- **REJECTED**: not accepted, with a reason. It does not count in the official balance.
- **ANULADO**: an approved expense later cancelled. It no longer counts in the official balance.

## Interpretation rules

- “Balance”, “total approved” and “statement” refer to the official approved totals for a period.
- Pending expenses are not part of the official approved total; explain them separately.
- Do not recalculate totals when a tool already supplies them.
- Do not infer deductibility or approval from the category name alone. Use the tool result.
- An annual statement requires an explicit year. If the year is missing, ask for confirmation of the current server year or another year before executing an annual tool.
- Never assume or invent a year from the model's date, examples or conversation history.
