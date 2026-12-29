export type CheckSectionId = "cab" | "walkaround" | "working";

export const CHECK_SECTIONS: { id: CheckSectionId; label: string }[] = [
  { id: "cab", label: "Cab and controls" },
  { id: "walkaround", label: "Walk round the outside" },
  { id: "working", label: "Working parts / load" },
];

const SECTION_ORDERS: Record<string, Record<CheckSectionId, number[]>> = {
  "360° Excavator": {
    cab: [8, 9, 12, 13, 14, 17],
    walkaround: [1, 2, 3, 4, 7, 10, 11, 15, 16],
    working: [5, 6],
  },
  "Site Dumper": {
    cab: [3, 4, 7, 11, 12, 14],
    walkaround: [1, 2, 8, 9, 10, 13],
    working: [5, 6],
  },
  Telehandler: {
    cab: [9, 10, 13, 14, 15, 16, 17],
    walkaround: [1, 2, 11, 12],
    working: [3, 4, 5, 6, 7, 8],
  },
  "Ride-on Roller": {
    cab: [6, 7, 8, 11, 12, 13, 15],
    walkaround: [1, 3, 9, 10, 14],
    working: [2, 4, 5],
  },
  Van: {
    cab: [1, 8, 6],
    walkaround: [2, 3, 4, 5, 7, 9],
    working: [10],
  },
  Lorry: {
    cab: [1, 7, 5],
    walkaround: [2, 3, 4, 6],
    working: [8, 9, 10],
  },
};

export function sectionForItem(category: string, itemOrder: number, customSection?: string | null): CheckSectionId {
  if (customSection === "cab" || customSection === "walkaround" || customSection === "working") {
    return customSection;
  }
  const map = SECTION_ORDERS[category];
  if (!map) return "walkaround";
  for (const section of CHECK_SECTIONS) {
    if (map[section.id].includes(itemOrder)) return section.id;
  }
  return "walkaround";
}

export function sectionLabel(id: CheckSectionId): string {
  return CHECK_SECTIONS.find((section) => section.id === id)?.label || "Walk round the outside";
}
