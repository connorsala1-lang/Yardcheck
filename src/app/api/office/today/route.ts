import { requireOffice } from "@/lib/auth-guard";
import {
  getDb,
  listAllDriverTickets,
  listComplianceAlerts,
  listDefects,
  listChecksFiltered,
  listMachines,
  withLatestChecks,
} from "@/lib/db";
import { jsonOk } from "@/lib/http";
import { londonDateOf, londonToday } from "@/lib/london";

export const runtime = "nodejs";

type Action = {
  id: string;
  machine_id: string;
  title: string;
  detail: string;
  rank: number;
  when: string;
};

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

  const actions: Action[] = [];
  for (const tile of tiles) {
    if (tile.status === "Stopped") {
      actions.push({
        id: `stopped-${tile.id}`,
        machine_id: tile.id,
        title: `${tile.id} DO NOT USE`,
        detail: "Machine is stopped",
        rank: 1,
        when: tile.latest_check?.date_time || "",
      });
    }
  }
  for (const defect of defects) {
    if (defect.severity === "Stop work immediately") {
      actions.push({
        id: `stop-${defect.id}`,
        machine_id: defect.machine_id,
        title: `${defect.machine_id} stop-work fault`,
        detail: defect.description,
        rank: 1,
        when: defect.reported_date,
      });
    } else if (defect.rating === "Red") {
      actions.push({
        id: defect.id,
        machine_id: defect.machine_id,
        title: `${defect.machine_id} fault`,
        detail: defect.description,
        rank: 2,
        when: defect.reported_date,
      });
    }
  }

  const alerts = listComplianceAlerts();
  for (const alert of alerts) {
    if (alert.bucket !== "overdue") continue;
    if (["LOLER", "MOT", "PMI", "PUWER"].includes(alert.kind)) {
      actions.push({
        id: `${alert.machine_id}-${alert.kind}`,
        machine_id: alert.machine_id,
        title: `${alert.machine_id} ${alert.kind} overdue`,
        detail: alert.detail,
        rank: 3,
        when: alert.due_label,
      });
    }
  }

  for (const tile of tiles) {
    if (tile.bucket === "unchecked") {
      actions.push({
        id: `unchecked-${tile.id}`,
        machine_id: tile.id,
        title: `${tile.id} not checked today`,
        detail: tile.latest_check ? `Last check ${tile.latest_check.date_time}` : "No check yet",
        rank: 4,
        when: tile.latest_check?.date_time || "",
      });
    }
  }

  const nowOk = getNowOkReviews();
  for (const review of nowOk) {
    actions.push({
      id: `nowok-${review.defect_id}-${review.check_id}`,
      machine_id: review.machine_id,
      title: `${review.machine_id} driver says a fault is now OK`,
      detail: "The defect stays open until the office signs it off",
      rank: 5,
      when: review.created_at,
    });
  }

  for (const ticket of listAllDriverTickets()) {
    if (ticket.status === "EXPIRED") {
      actions.push({
        id: `expired-${ticket.id}`,
        machine_id: ticket.driver_id,
        title: `${ticket.driver_name || ticket.driver_id} ticket expired`,
        detail: ticket.title,
        rank: 6,
        when: ticket.expiry_date || "",
      });
    }
  }

  const serviceSeen = new Set<string>();
  for (const machine of machines) {
    const overdue =
      machine.service_prediction?.status === "OVERDUE" ||
      alerts.some((alert) => alert.machine_id === machine.id && alert.kind === "SERVICE" && alert.bucket === "overdue");
    if (overdue && !serviceSeen.has(machine.id)) {
      serviceSeen.add(machine.id);
      actions.push({
        id: `service-${machine.id}`,
        machine_id: machine.id,
        title: `${machine.id} service overdue`,
        detail: machine.service_prediction?.pill || "Service is overdue",
        rank: 7,
        when: machine.service_due_date || "",
      });
    }
  }

  for (const defect of defects.filter((item) => item.rating === "Orange")) {
    actions.push({
      id: `watch-${defect.id}`,
      machine_id: defect.machine_id,
      title: `${defect.machine_id} watch item`,
      detail: defect.description,
      rank: 8,
      when: defect.reported_date,
    });
  }

  for (const alert of alerts) {
    if (alert.bucket === "overdue") continue;
    const days = daysFromToday(alert.due_label, today);
    if (days == null || days > 14) continue;
    actions.push({
      id: `due-${alert.machine_id}-${alert.kind}`,
      machine_id: alert.machine_id,
      title: `${alert.machine_id} ${alert.kind} due`,
      detail: alert.detail,
      rank: days <= 7 ? 9 : 10,
      when: alert.due_label,
    });
  }

  for (const ticket of listAllDriverTickets()) {
    if (ticket.status === "EXPIRING SOON") {
      actions.push({
        id: `expiring-${ticket.id}`,
        machine_id: ticket.driver_id,
        title: `${ticket.driver_name || ticket.driver_id} ticket expiring`,
        detail: ticket.title,
        rank: 10,
        when: ticket.expiry_date || "",
      });
    }
  }

  const flagged = listChecksFiltered({ flag: "worth_a_look", limit: 50 }).checks;
  for (const check of flagged) {
    actions.push({
      id: `worth-${check.id}`,
      machine_id: check.machine_id,
      title: `${check.machine_id} worth a look`,
      detail: `${check.id} · ${check.operator_name}`,
      rank: 11,
      when: check.date_time,
    });
  }

  for (const machine of machines) {
    if (machine.vehicle_class === "Van" || machine.vehicle_class === "Lorry") {
      for (const [kind, due] of [["MOT", machine.mot_due_date], ["Tax", machine.tax_due_date]] as const) {
        if (!due) continue;
        const days = daysFromToday(due, today);
        if (days != null && days <= 30) {
          actions.push({
            id: `${kind}-${machine.id}`,
            machine_id: machine.id,
            title: days < 0 ? `${machine.id} ${kind} expired` : `${machine.id} ${kind} due soon`,
            detail: `${kind} due ${due}`,
            rank: days < 0 ? 3 : 9,
            when: due,
          });
        }
      }
    }
    if (machine.setup_status === "operator_confirmed" || machine.setup_status === "guessed" || machine.setup_status === "unset") {
      actions.push({
        id: `setup-${machine.id}`,
        machine_id: machine.id,
        title: "New machine added, please confirm",
        detail: `${machine.id} · ${machine.name}`,
        rank: 5,
        when: machine.updated_at,
      });
    }
  }

  actions.sort(
    (a, b) => a.rank - b.rank || a.when.localeCompare(b.when) || a.machine_id.localeCompare(b.machine_id),
  );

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

function daysFromToday(due: string, today: string): number | null {
  if (!due) return null;
  const start = new Date(`${today}T00:00:00Z`).getTime();
  const end = new Date(`${due.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86400000);
}

function getNowOkReviews(): Array<{ defect_id: string; check_id: string; machine_id: string; created_at: string }> {
  return getDb()
    .prepare(
      `SELECT r.defect_id, r.check_id, d.machine_id, r.created_at
       FROM defect_reviews r
       JOIN defects d ON d.id = r.defect_id
       WHERE r.outcome = 'now_ok' AND d.status = 'Open'`,
    )
    .all() as Array<{ defect_id: string; check_id: string; machine_id: string; created_at: string }>;
}
