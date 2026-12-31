/** What a recorded change can be about. An action is "area.what", such as "dues.status". */
export const CHANGE_AREAS = {
  dues: "Dues",
  expense: "Expenses",
  budget: "Budgets",
  donation: "Donations",
  ledger: "Other money",
  role: "Roles and access",
} as const;
export type ChangeArea = keyof typeof CHANGE_AREAS;
