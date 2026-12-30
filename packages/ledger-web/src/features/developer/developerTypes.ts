export type LedgerJevProfile = "ledger-contador" | "ledger-cliente";

export interface LedgerJevCaseInput {
  name: string;
  message: string;
  expected: string;
}
