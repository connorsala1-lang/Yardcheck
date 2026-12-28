import type { VehicleClass } from "@/lib/types";

const STYLES: Record<VehicleClass, string> = {
  Plant: "bg-[#1b2c38] text-white",
  Van: "bg-[#d97706] text-[#1a1206]",
  Lorry: "bg-[#1d4ed8] text-white",
};

export function ClassBadge({ value }: { value: VehicleClass | string | undefined }) {
  const klass = (value === "Van" || value === "Lorry" ? value : "Plant") as VehicleClass;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide ${STYLES[klass]}`}
    >
      {klass}
    </span>
  );
}
