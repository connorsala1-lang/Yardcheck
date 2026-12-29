import { requireOffice } from "@/lib/auth-guard";
import { listDefects, listMachines, withLatestChecks } from "@/lib/db";
import { jsonOk } from "@/lib/http";
import { londonDateOf, londonToday } from "@/lib/london";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const today = londonToday();
  const machines = withLatestChecks(listMachines());
  const defects = listDefects({ status: "Open" });
  const defectsByMachine = new Map<string, typeof defects>();
  for (const defect of defects) {
    const list = defectsByMachine.get(defect.machine_id) ?? [];
    list.push(defect);
    defectsByMachine.set(defect.machine_id, list);
  }

  const tiles = machines.map((machine) => {
    const open = defectsByMachine.get(machine.id) ?? [];
    const checkedToday = Boolean(
      machine.latest_check && londonDateOf(machine.latest_check.date_time) === today,
    );
    const defective = machine.status === "Stopped" || open.length > 0;
    const bucket = defective ? "defective" : checkedToday ? "good" : "unchecked";
    return {
      id: machine.id,
      name: machine.name,
      status: machine.status,
      bucket,
      checked_today: checkedToday,
      latest_check: machine.latest_check ?? null,
      open_defects: open.length,
    };
  });

  const actions = [
    ...tiles
      .filter((tile) => tile.status === "Stopped")
      .map((tile) => ({
        id: `stopped-${tile.id}`,
        machine_id: tile.id,
        title: `${tile.id} DO NOT USE`,
        detail: "Machine is stopped",
        rank: 1,
      })),
    ...defects
      .filter((defect) => defect.rating === "Red")
      .map((defect) => ({
        id: defect.id,
        machine_id: defect.machine_id,
        title: `${defect.machine_id} fault`,
        detail: defect.description,
        rank: defect.severity === "Stop work immediately" ? 1 : 2,
      })),
    ...tiles
      .filter((tile) => tile.bucket === "unchecked")
      .map((tile) => ({
        id: `unchecked-${tile.id}`,
        machine_id: tile.id,
        title: `${tile.id} not checked today`,
        detail: tile.latest_check
          ? `Last check ${tile.latest_check.date_time}`
          : "No check yet",
        rank: 4,
      })),
  ].sort((a, b) => a.rank - b.rank || a.machine_id.localeCompare(b.machine_id));

  return jsonOk({
    today,
    counts: {
      good: tiles.filter((tile) => tile.bucket === "good").length,
      defective: tiles.filter((tile) => tile.bucket === "defective").length,
      unchecked: tiles.filter((tile) => tile.bucket === "unchecked").length,
    },
    actions,
    tiles,
  });
}
