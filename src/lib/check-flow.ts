import type { CheckResult } from "./types";

export const DEFECT_REASONS = [
  "Leak",
  "Damaged",
  "Not working",
  "Missing",
  "Worn",
  "Something else",
] as const;

export type DefectReason = (typeof DEFECT_REASONS)[number];
export type AnswerSource = "individual" | "section_all_ok" | "existing_defect";

export function displayRating(result: CheckResult | ""): string {
  if (result === "Green") return "OK";
  if (result === "Orange") return "Watch";
  if (result === "Red") return "Fault";
  if (result === "NA") return "N/A";
  return "Not checked";
}

export function defectDescription(input: {
  reason?: string | null;
  note?: string | null;
  photo?: boolean;
  cannotPhoto?: boolean;
}): string {
  const parts: string[] = [];
  if (input.reason) parts.push(input.reason);
  if (input.photo) parts.push("photo attached");
  if (input.cannotPhoto) parts.push("Can't take photo");
  if (input.note?.trim()) parts.push(input.note.trim());
  return parts.join(" — ");
}

export function worthALookThreshold(itemCount: number): number {
  return Math.max(30, 3 * itemCount);
}

export function itemKey(item: { id: number; custom?: boolean }): string {
  return `${item.custom ? "custom" : "master"}:${item.id}`;
}
