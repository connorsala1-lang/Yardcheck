import type { MachineCategory, VehicleClass } from "./types";

export type SetupGuess = {
  category: string;
  make: string;
  model: string;
  size: string;
  needs_loler: boolean;
  confidence: number;
  label: string;
};

export const SETUP_CATEGORIES = [
  "excavator",
  "mini excavator",
  "dumper",
  "roller",
  "telehandler",
  "dozer",
  "backhoe loader",
  "van",
  "lorry",
] as const;

export function checklistCategoryFor(guessCategory: string): {
  category: MachineCategory;
  vehicle_class: VehicleClass;
} {
  const value = guessCategory.toLowerCase();
  if (value.includes("van")) return { category: "Van", vehicle_class: "Van" };
  if (value.includes("lorry") || value.includes("hgv") || value.includes("truck")) {
    return { category: "Lorry", vehicle_class: "Lorry" };
  }
  if (value.includes("dump")) return { category: "Site Dumper", vehicle_class: "Plant" };
  if (value.includes("roller")) return { category: "Ride-on Roller", vehicle_class: "Plant" };
  if (value.includes("tele")) return { category: "Telehandler", vehicle_class: "Plant" };
  return { category: "360° Excavator", vehicle_class: "Plant" };
}

export function guessLabel(guess: Pick<SetupGuess, "make" | "model" | "category" | "size">): string {
  const name = [guess.make, guess.model].filter(Boolean).join(" ").trim();
  const kind = [guess.size, guess.category].filter(Boolean).join(" ");
  return [name, kind].filter(Boolean).join(" · ") || "Unknown machine";
}

export function machineNeedsSetup(machine: { setup_status?: string | null; make_model?: string | null }): boolean {
  if (machine.setup_status === "unset" || machine.setup_status === "guessed") return true;
  return false;
}
