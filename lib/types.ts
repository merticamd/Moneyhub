export const CATEGORIES = [
  "Wonen",
  "Energie & water",
  "Telecom & internet",
  "Verzekeringen",
  "Auto & vervoer",
  "Belastingen",
  "Abonnementen",
  "Gezondheid",
  "Overig",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const FREQUENCIES = ["monthly", "quarterly", "semiannual", "yearly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const HOUSEHOLD_ROLES = ["owner", "member", "viewer"] as const;
export type HouseholdRole = (typeof HOUSEHOLD_ROLES)[number];

export const ROLE_LABELS: Record<HouseholdRole, string> = {
  owner: "Eigenaar",
  member: "Lid",
  viewer: "Alleen lezen",
};
