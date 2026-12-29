import Database from "better-sqlite3";
import { dbPath } from "./paths";
import {
  SEED_CHECK_ITEMS,
  SEED_CHECKS,
  SEED_DEFECTS,
  SEED_DRIVERS,
  SEED_FEEDBACK,
  SEED_JOBS,
  SEED_MACHINES,
  SEED_OFFICE_USER,
  SEED_ROAD_VEHICLES,
  SEED_TICKETS,
} from "./seed-data";
import { hashSecret, verifySecret } from "./auth";
import { getAuthCredentials } from "./credentials";
import {
  isRoadVehicle,
  vehicleClassForCategory,
  type AppFeedback,
  type AssetReading,
  type CheckItemMaster,
  type CheckItemResult,
  type CheckSubmitPayload,
  type ComplianceAlert,
  type CustomCheckItem,
  type CustomCheckScope,
  type DashboardStats,
  type Defect,
  type Driver,
  type DriverTicket,
  type FeedbackStatus,
  type JobCost,
  type LatestCheckSummary,
  type TicketStatus,
  type Machine,
  type MachineCostSummary,
  type PrestartCheck,
  type PrestartCheckDetail,
  type UsageUnit,
  type VehicleClass,
} from "./types";
import { customScopeForMachine } from "./fleet";
import { londonToday } from "./london";
import { sectionForItem } from "./check-sections";
import { defectDescription, worthALookThreshold } from "./check-flow";
import {
  addMonthsIso,
  predictService,
  suggestServiceInterval,
  usageUnitFor,
} from "./service-prediction";

type SqliteDb = Database.Database;

const globalForDb = globalThis as unknown as { yardcheckDb?: SqliteDb };

function nowIso(): string {
  return new Date().toISOString();
}

function todayDate(): string {
  return londonToday();
}

function asBool(value: unknown): boolean {
  return Boolean(value);
}

function mapMachine(row: Record<string, unknown>): Machine {
  return {
    id: String(row.id),
    name: String(row.name),
    vehicle_class: ((row.vehicle_class as VehicleClass) ||
      vehicleClassForCategory(String(row.category))) as VehicleClass,
    category: row.category as Machine["category"],
    make_model: String(row.make_model),
    serial_no: String(row.serial_no),
    registration: (row.registration as string | null) ?? null,
    current_hours: Number(row.current_hours),
    last_service_hours: Number(row.last_service_hours),
    next_service_hours: Number(row.next_service_hours),
    current_mileage: row.current_mileage == null ? null : Number(row.current_mileage),
    loler_due_date: (row.loler_due_date as string | null) ?? null,
    puwer_due_date: (row.puwer_due_date as string | null) ?? null,
    mot_due_date: (row.mot_due_date as string | null) ?? null,
    service_due_date: (row.service_due_date as string | null) ?? null,
    pmi_due_date:
      ((row.pmi_6wk_due_date as string | null) ??
        (row.pmi_due_date as string | null)) ??
      null,
    pmi_6wk_due_date:
      ((row.pmi_6wk_due_date as string | null) ??
        (row.pmi_due_date as string | null)) ??
      null,
    current_reading:
      row.current_reading == null
        ? isRoadVehicle(
            ((row.vehicle_class as VehicleClass) ||
              vehicleClassForCategory(String(row.category))) as VehicleClass,
          )
          ? row.current_mileage == null
            ? null
            : Number(row.current_mileage)
          : Number(row.current_hours)
        : Number(row.current_reading),
    service_interval_units:
      row.service_interval_units == null ? null : Number(row.service_interval_units),
    next_service_reading:
      row.next_service_reading == null ? null : Number(row.next_service_reading),
    usage_unit: ((row.usage_unit as UsageUnit | null) ?? null) as UsageUnit | null,
    status: row.status as Machine["status"],
    setup_status: (row.setup_status as Machine["setup_status"]) || "confirmed",
    setup_guess: (row.setup_guess as string | null) ?? null,
    tax_due_date: (row.tax_due_date as string | null) ?? null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function mapDriver(db: SqliteDb, row: Record<string, unknown>): Driver {
  const assigned = db
    .prepare(
      "SELECT machine_id FROM driver_machines WHERE driver_id = ? ORDER BY machine_id",
    )
    .all(String(row.id)) as { machine_id: string }[];
  return {
    id: String(row.id),
    name: String(row.name),
    tickets_certs: String(row.tickets_certs ?? ""),
    primary_site: String(row.primary_site ?? ""),
    client_email: row.client_email ? String(row.client_email) : null,
    login_email: row.login_email ? String(row.login_email) : null,
    active: asBool(row.active),
    created_at: String(row.created_at),
    assigned_machine_ids: assigned.map((item) => item.machine_id),
    session_version: Number(row.session_version ?? 1),
  };
}

function mapCheck(row: Record<string, unknown>): PrestartCheck {
  return {
    id: String(row.id),
    date_time: String(row.date_time),
    machine_id: String(row.machine_id),
    driver_id: (row.driver_id as string | null) ?? null,
    operator_name: String(row.operator_name),
    engine_hours: Number(row.engine_hours),
    overall_status: row.overall_status as PrestartCheck["overall_status"],
    defect_flagged: asBool(row.defect_flagged),
    defect_severity: (row.defect_severity as PrestartCheck["defect_severity"]) ?? null,
    notes: (row.notes as string | null) ?? null,
    machine_name: row.machine_name ? String(row.machine_name) : undefined,
    machine_category: row.machine_category ? String(row.machine_category) : undefined,
    machine_vehicle_class: row.machine_vehicle_class
      ? (String(row.machine_vehicle_class) as VehicleClass)
      : undefined,
    machine_make_model: row.machine_make_model
      ? String(row.machine_make_model)
      : undefined,
    machine_registration:
      row.machine_registration == null ? null : String(row.machine_registration),
    duration_seconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    review_flags: row.review_flags ? (JSON.parse(String(row.review_flags)) as string[]) : null,
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
  };
}

function mapItem(row: Record<string, unknown>): CheckItemResult {
  return {
    id: Number(row.id),
    check_id: String(row.check_id),
    master_item_id: row.master_item_id == null ? null : Number(row.master_item_id),
    item_order: Number(row.item_order),
    check_item: String(row.check_item),
    result: row.result as CheckItemResult["result"],
    orange_note: (row.orange_note as string | null) ?? null,
    red_severity: (row.red_severity as CheckItemResult["red_severity"]) ?? null,
    red_description: (row.red_description as string | null) ?? null,
    photo_url: (row.photo_url as string | null) ?? null,
  };
}

function mapDefect(row: Record<string, unknown>): Defect {
  return {
    id: String(row.id),
    check_id: (row.check_id as string | null) ?? null,
    check_item_result_id:
      row.check_item_result_id == null ? null : Number(row.check_item_result_id),
    item_order: row.item_order == null ? null : Number(row.item_order),
    check_item: (row.check_item as string | null) ?? null,
    reported_date: String(row.reported_date),
    machine_id: String(row.machine_id),
    reported_by: String(row.reported_by),
    description: String(row.description),
    severity: row.severity as Defect["severity"],
    status: row.status as Defect["status"],
    resolved_date: (row.resolved_date as string | null) ?? null,
    repair_cost_gbp:
      row.repair_cost_gbp == null ? null : Number(row.repair_cost_gbp),
    photo_url: (row.photo_url as string | null) ?? null,
    rating: row.rating as Defect["rating"],
    machine_name: row.machine_name ? String(row.machine_name) : undefined,
    workflow_status:
      (row.workflow_status as Defect["workflow_status"]) ||
      (row.status === "Resolved" ? "signed_off" : "reported"),
    fitter_name: (row.fitter_name as string | null) ?? null,
    fixed_at: (row.fixed_at as string | null) ?? null,
    fixed_note: (row.fixed_note as string | null) ?? null,
    fixed_photo_url: (row.fixed_photo_url as string | null) ?? null,
    signed_off_by: (row.signed_off_by as string | null) ?? null,
    signed_off_at: (row.signed_off_at as string | null) ?? null,
  };
}

function mapJob(row: Record<string, unknown>): JobCost {
  const fuel = Number(row.fuel_cost_gbp);
  const parts = Number(row.repair_parts_gbp);
  const labour = Number(row.fitter_labour_gbp);
  return {
    id: String(row.id),
    date: String(row.date),
    machine_id: String(row.machine_id),
    job_site: String(row.job_site),
    hours_worked: Number(row.hours_worked),
    fuel_cost_gbp: fuel,
    repair_parts_gbp: parts,
    fitter_labour_gbp: labour,
    total_cost_gbp: fuel + parts + labour,
    notes: (row.notes as string | null) ?? null,
    machine_name: row.machine_name ? String(row.machine_name) : undefined,
  };
}

function nextPrefixedId(db: SqliteDb, table: string, prefix: string, width: number): string {
  const row = db
    .prepare(
      `SELECT id FROM ${table} WHERE id LIKE ? ORDER BY CAST(SUBSTR(id, ?) AS INTEGER) DESC LIMIT 1`,
    )
    .get(`${prefix}%`, prefix.length + 1) as { id: string } | undefined;
  const current = row ? Number(row.id.slice(prefix.length)) : 0;
  return `${prefix}${String(current + 1).padStart(width, "0")}`;
}

function migrate(db: SqliteDb) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS machines (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      make_model TEXT NOT NULL,
      serial_no TEXT NOT NULL,
      current_hours REAL NOT NULL DEFAULT 0,
      last_service_hours REAL NOT NULL DEFAULT 0,
      next_service_hours REAL NOT NULL DEFAULT 0,
      loler_due_date TEXT,
      puwer_due_date TEXT,
      status TEXT NOT NULL DEFAULT 'In service',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      vehicle_class TEXT NOT NULL DEFAULT 'Plant',
      registration TEXT,
      current_mileage REAL,
      mot_due_date TEXT,
      service_due_date TEXT,
      pmi_due_date TEXT,
      pmi_6wk_due_date TEXT,
      current_reading REAL,
      service_interval_units INTEGER,
      next_service_reading REAL,
      usage_unit TEXT
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      tickets_certs TEXT NOT NULL DEFAULT '',
      primary_site TEXT NOT NULL DEFAULT '',
      client_email TEXT,
      login_email TEXT,
      pin_hash TEXT,
      session_version INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS office_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_machines (
      driver_id TEXT NOT NULL,
      machine_id TEXT NOT NULL,
      PRIMARY KEY (driver_id, machine_id),
      FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS check_items_master (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      item_order INTEGER NOT NULL,
      check_item TEXT NOT NULL,
      critical_stop_work INTEGER NOT NULL DEFAULT 0,
      UNIQUE(category, item_order)
    );

    CREATE TABLE IF NOT EXISTS prestart_checks (
      id TEXT PRIMARY KEY,
      date_time TEXT NOT NULL,
      machine_id TEXT NOT NULL,
      driver_id TEXT,
      operator_name TEXT NOT NULL,
      engine_hours REAL NOT NULL,
      overall_status TEXT NOT NULL,
      defect_flagged INTEGER NOT NULL DEFAULT 0,
      defect_severity TEXT,
      notes TEXT,
      idempotency_key TEXT,
      FOREIGN KEY (machine_id) REFERENCES machines(id)
    );

    CREATE TABLE IF NOT EXISTS check_item_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      check_id TEXT NOT NULL,
      master_item_id INTEGER,
      item_order INTEGER NOT NULL,
      check_item TEXT NOT NULL,
      result TEXT NOT NULL,
      orange_note TEXT,
      red_severity TEXT,
      red_description TEXT,
      photo_url TEXT,
      FOREIGN KEY (check_id) REFERENCES prestart_checks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS defects (
      id TEXT PRIMARY KEY,
      check_id TEXT,
      check_item_result_id INTEGER,
      item_order INTEGER,
      check_item TEXT,
      reported_date TEXT NOT NULL,
      machine_id TEXT NOT NULL,
      reported_by TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      resolved_date TEXT,
      repair_cost_gbp REAL,
      photo_url TEXT,
      rating TEXT NOT NULL,
      FOREIGN KEY (machine_id) REFERENCES machines(id)
    );

    CREATE TABLE IF NOT EXISTS job_cost_log (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      machine_id TEXT NOT NULL,
      job_site TEXT NOT NULL,
      hours_worked REAL NOT NULL,
      fuel_cost_gbp REAL NOT NULL DEFAULT 0,
      repair_parts_gbp REAL NOT NULL DEFAULT 0,
      fitter_labour_gbp REAL NOT NULL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY (machine_id) REFERENCES machines(id)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id TEXT NOT NULL,
      email TEXT NOT NULL,
      company_name TEXT,
      status TEXT NOT NULL,
      mode TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_check_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope_type TEXT NOT NULL,
      scope_value TEXT NOT NULL,
      label TEXT NOT NULL,
      category_group TEXT NOT NULL DEFAULT 'Office Custom Checks',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS driver_tickets (
      id TEXT PRIMARY KEY,
      driver_id TEXT NOT NULL,
      ticket_type TEXT NOT NULL,
      title TEXT NOT NULL,
      card_number TEXT,
      expiry_date TEXT,
      photo_path TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS asset_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      asset_id TEXT NOT NULL,
      reading REAL NOT NULL,
      unit TEXT NOT NULL,
      recorded_at TEXT NOT NULL,
      source TEXT NOT NULL,
      driver_id TEXT,
      FOREIGN KEY (asset_id) REFERENCES machines(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_feedback (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      category TEXT NOT NULL,
      message TEXT NOT NULL,
      page_path TEXT,
      photo_path TEXT,
      status TEXT NOT NULL DEFAULT 'NEW',
      office_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_checks_machine ON prestart_checks(machine_id);
    CREATE INDEX IF NOT EXISTS idx_checks_time ON prestart_checks(date_time);
    CREATE INDEX IF NOT EXISTS idx_defects_status ON defects(status, rating);
    CREATE INDEX IF NOT EXISTS idx_jobs_machine ON job_cost_log(machine_id);
    CREATE INDEX IF NOT EXISTS idx_asset_readings_asset ON asset_readings(asset_id, recorded_at);
    CREATE INDEX IF NOT EXISTS idx_feedback_status ON app_feedback(status, created_at);

    CREATE TABLE IF NOT EXISTS upload_files (
      filename TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      owner_role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  ensureMachineColumns(db);
  ensureDriverColumns(db);
  ensureOfficeColumns(db);
  ensureCheckColumns(db);
  ensurePhase2Schema(db);
}

function ensureDriverColumns(db: SqliteDb) {
  const columns = new Set(
    (db.prepare("PRAGMA table_info(drivers)").all() as { name: string }[]).map(
      (column) => column.name,
    ),
  );
  if (!columns.has("client_email")) {
    db.exec("ALTER TABLE drivers ADD COLUMN client_email TEXT");
  }
  if (!columns.has("login_email")) {
    db.exec("ALTER TABLE drivers ADD COLUMN login_email TEXT");
  }
  if (!columns.has("pin_hash")) {
    db.exec("ALTER TABLE drivers ADD COLUMN pin_hash TEXT");
  }
  if (!columns.has("session_version")) {
    db.exec("ALTER TABLE drivers ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1");
  }
}

function ensureOfficeColumns(db: SqliteDb) {
  const columns = new Set(
    (db.prepare("PRAGMA table_info(office_users)").all() as { name: string }[]).map(
      (column) => column.name,
    ),
  );
  if (!columns.has("session_version")) {
    db.exec("ALTER TABLE office_users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1");
  }
}

function addColumn(db: SqliteDb, table: string, name: string, ddl: string) {
  const columns = new Set(
    (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((column) => column.name),
  );
  if (!columns.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`);
}

function ensurePhase2Schema(db: SqliteDb) {
  addColumn(db, "check_items_master", "section", "TEXT");
  addColumn(db, "check_items_master", "display_order", "INTEGER");
  addColumn(db, "custom_check_items", "section", "TEXT NOT NULL DEFAULT 'walkaround'");
  addColumn(db, "prestart_checks", "schema_version", "INTEGER NOT NULL DEFAULT 1");
  addColumn(db, "prestart_checks", "machine_photo_url", "TEXT");
  addColumn(db, "prestart_checks", "machine_photo_missing_reason", "TEXT");
  addColumn(db, "prestart_checks", "spot_item_key", "TEXT");
  addColumn(db, "prestart_checks", "started_at", "TEXT");
  addColumn(db, "prestart_checks", "received_at", "TEXT");
  addColumn(db, "prestart_checks", "duration_seconds", "INTEGER");
  addColumn(db, "prestart_checks", "review_flags", "TEXT");
  addColumn(db, "check_item_results", "item_key", "TEXT");
  addColumn(db, "check_item_results", "section", "TEXT");
  addColumn(db, "check_item_results", "answer_source", "TEXT");
  addColumn(db, "check_item_results", "reason_code", "TEXT");
  addColumn(db, "defects", "item_key", "TEXT");
  addColumn(db, "defects", "reason_code", "TEXT");
  db.exec(`
    CREATE TABLE IF NOT EXISTS defect_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      defect_id TEXT NOT NULL REFERENCES defects(id),
      check_id TEXT NOT NULL REFERENCES prestart_checks(id),
      outcome TEXT NOT NULL CHECK (outcome IN ('still_there','now_ok','worse')),
      created_at TEXT NOT NULL,
      UNIQUE(defect_id, check_id)
    );
    CREATE INDEX IF NOT EXISTS idx_defects_machine_status ON defects(machine_id, status);
    CREATE INDEX IF NOT EXISTS idx_checks_driver_time ON prestart_checks(driver_id, date_time);
    CREATE TABLE IF NOT EXISTS service_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id TEXT NOT NULL REFERENCES machines(id),
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      reading REAL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS check_review_audit (
      check_id TEXT PRIMARY KEY REFERENCES prestart_checks(id),
      reviewed_by TEXT NOT NULL,
      reviewed_at TEXT NOT NULL
    );
  `);
  addColumn(db, "defects", "workflow_status", "TEXT NOT NULL DEFAULT 'reported'");
  addColumn(db, "defects", "fitter_name", "TEXT");
  addColumn(db, "defects", "fixed_at", "TEXT");
  addColumn(db, "defects", "fixed_note", "TEXT");
  addColumn(db, "defects", "fixed_photo_url", "TEXT");
  addColumn(db, "defects", "signed_off_by", "TEXT");
  addColumn(db, "defects", "signed_off_at", "TEXT");
  addColumn(db, "prestart_checks", "company_name_snapshot", "TEXT");
  db.exec(`
    CREATE TABLE IF NOT EXISTS defect_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      defect_id TEXT NOT NULL REFERENCES defects(id),
      action TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );
  `);
  db.prepare(
    "UPDATE defects SET workflow_status = 'signed_off' WHERE status = 'Resolved' AND (workflow_status IS NULL OR workflow_status = 'reported')",
  ).run();
  db.prepare(
    "UPDATE defects SET workflow_status = 'reported' WHERE status = 'Open' AND (workflow_status IS NULL OR workflow_status = '')",
  ).run();
  addColumn(db, "machines", "setup_status", "TEXT NOT NULL DEFAULT 'confirmed'");
  addColumn(db, "machines", "setup_guess", "TEXT");
  addColumn(db, "machines", "tax_due_date", "TEXT");
  db.exec(`
    CREATE TABLE IF NOT EXISTS vehicle_compliance (
      machine_id TEXT PRIMARY KEY REFERENCES machines(id),
      registration TEXT NOT NULL,
      make TEXT,
      colour TEXT,
      fuel TEXT,
      tax_status TEXT,
      tax_due TEXT,
      mot_status TEXT,
      mot_due TEXT,
      mot_history TEXT,
      checked_at TEXT NOT NULL,
      source TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS machine_setup_learning (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      machine_id TEXT NOT NULL,
      photo_url TEXT,
      guess_json TEXT NOT NULL,
      confirmed_json TEXT,
      corrected INTEGER NOT NULL DEFAULT 0,
      actor_role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function ensureCheckColumns(db: SqliteDb) {
  const columns = new Set(
    (db.prepare("PRAGMA table_info(prestart_checks)").all() as { name: string }[]).map(
      (column) => column.name,
    ),
  );
  if (!columns.has("idempotency_key")) {
    db.exec("ALTER TABLE prestart_checks ADD COLUMN idempotency_key TEXT");
  }
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_checks_idempotency ON prestart_checks(idempotency_key) WHERE idempotency_key IS NOT NULL",
  );
}

function ensureMachineColumns(db: SqliteDb) {
  const columns = new Set(
    (db.prepare("PRAGMA table_info(machines)").all() as { name: string }[]).map(
      (column) => column.name,
    ),
  );
  const additions: [string, string][] = [
    ["vehicle_class", "TEXT NOT NULL DEFAULT 'Plant'"],
    ["registration", "TEXT"],
    ["current_mileage", "REAL"],
    ["mot_due_date", "TEXT"],
    ["service_due_date", "TEXT"],
    ["pmi_due_date", "TEXT"],
    ["pmi_6wk_due_date", "TEXT"],
    ["current_reading", "REAL"],
    ["service_interval_units", "INTEGER"],
    ["next_service_reading", "REAL"],
    ["usage_unit", "TEXT"],
  ];
  for (const [name, ddl] of additions) {
    if (!columns.has(name)) {
      db.exec(`ALTER TABLE machines ADD COLUMN ${name} ${ddl}`);
    }
  }
  db.exec(`
    UPDATE machines
    SET pmi_6wk_due_date = pmi_due_date
    WHERE (pmi_6wk_due_date IS NULL OR TRIM(pmi_6wk_due_date) = '')
      AND pmi_due_date IS NOT NULL
      AND TRIM(pmi_due_date) != ''
  `);
}

function machineCount(db: SqliteDb): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM machines").get() as { n: number }).n;
}

export function getMeta(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setMeta(key: string, value: string): void {
  getDb()
    .prepare(
      `INSERT INTO meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value);
}

export function companySettings(): { name: string; location: string; phone: string } {
  return {
    name: getMeta("company_name") || process.env.YARDCHECK_COMPANY_NAME || "YardCheck",
    location: getMeta("company_location") || "",
    phone: getMeta("company_phone") || "",
  };
}

function seedIfEmpty(db: SqliteDb) {
  if (machineCount(db) > 0) return;

  const stamp = nowIso();
  const insertMachine = db.prepare(`
    INSERT INTO machines (
      id, name, vehicle_class, category, make_model, serial_no, current_hours, last_service_hours,
      next_service_hours, loler_due_date, puwer_due_date, service_due_date, status, created_at, updated_at
    ) VALUES (@id, @name, @vehicle_class, @category, @make_model, @serial_no, @current_hours, @last_service_hours,
      @next_service_hours, @loler_due_date, @puwer_due_date, @service_due_date, @status, @created_at, @updated_at)
  `);
  const insertRoadVehicle = db.prepare(`
    INSERT INTO machines (
      id, name, vehicle_class, category, make_model, serial_no, registration,
      current_hours, last_service_hours, next_service_hours, current_mileage,
      loler_due_date, puwer_due_date, mot_due_date, service_due_date, pmi_due_date,
      pmi_6wk_due_date, status, created_at, updated_at
    ) VALUES (
      @id, @name, @vehicle_class, @category, @make_model, @serial_no, @registration,
      @current_hours, @last_service_hours, @next_service_hours, @current_mileage,
      @loler_due_date, @puwer_due_date, @mot_due_date, @service_due_date, @pmi_due_date,
      @pmi_6wk_due_date, @status, @created_at, @updated_at
    )
  `);
  const insertDriver = db.prepare(`
    INSERT INTO drivers (id, name, tickets_certs, primary_site, client_email, login_email, pin_hash, active, created_at)
    VALUES (@id, @name, @tickets_certs, @primary_site, @client_email, @login_email, @pin_hash, @active, @created_at)
  `);
  const insertAssign = db.prepare(
    "INSERT INTO driver_machines (driver_id, machine_id) VALUES (?, ?)",
  );
  const insertItem = db.prepare(`
    INSERT INTO check_items_master (category, item_order, check_item, critical_stop_work)
    VALUES (?, ?, ?, ?)
  `);
  const insertCheck = db.prepare(`
    INSERT INTO prestart_checks (
      id, date_time, machine_id, driver_id, operator_name, engine_hours,
      overall_status, defect_flagged, defect_severity, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertResult = db.prepare(`
    INSERT INTO check_item_results (
      check_id, master_item_id, item_order, check_item, result,
      orange_note, red_severity, red_description, photo_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDefect = db.prepare(`
    INSERT INTO defects (
      id, check_id, check_item_result_id, item_order, check_item, reported_date,
      machine_id, reported_by, description, severity, status, resolved_date,
      repair_cost_gbp, photo_url, rating
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertJob = db.prepare(`
    INSERT INTO job_cost_log (
      id, date, machine_id, job_site, hours_worked, fuel_cost_gbp,
      repair_parts_gbp, fitter_labour_gbp, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    // Recheck inside the transaction so a concurrent cold start cannot seed twice.
    if (machineCount(db) > 0) return;
    const storedMode = db.prepare("SELECT value FROM meta WHERE key = 'seed_demo'").get() as
      | { value: string }
      | undefined;
    const seedDemo = storedMode ? storedMode.value !== "false" : process.env.YARDCHECK_SEED_DEMO !== "false";
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('seed_demo', ?)").run(seedDemo ? "true" : "false");
    if (!seedDemo) {
      const insertItem = db.prepare(`
        INSERT OR IGNORE INTO check_items_master (category, item_order, check_item, critical_stop_work)
        VALUES (?, ?, ?, ?)
      `);
      for (const item of SEED_CHECK_ITEMS) insertItem.run(item[0], item[1], item[2], item[3] ? 1 : 0);
      db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('company_name', ?)").run(
        process.env.YARDCHECK_COMPANY_NAME || "YardCheck",
      );
      return;
    }

    for (const machine of SEED_MACHINES) {
      insertMachine.run({
        ...machine,
        vehicle_class: "Plant",
        created_at: stamp,
        updated_at: stamp,
      });
    }
    // Road vehicles must exist before driver assignments such as KPH-V01 / KPH-L01.
    for (const vehicle of SEED_ROAD_VEHICLES) {
      insertRoadVehicle.run({
        ...vehicle,
        created_at: stamp,
        updated_at: stamp,
      });
    }
    for (const driver of SEED_DRIVERS) {
      insertDriver.run({
        id: driver.id,
        name: driver.name,
        tickets_certs: driver.tickets_certs,
        primary_site: driver.primary_site,
        client_email: driver.client_email,
        login_email: driver.login_email,
        pin_hash: (() => {
          const pin = getAuthCredentials()?.driverPins[driver.id];
          return pin ? hashSecret(pin) : null;
        })(),
        active: driver.active ? 1 : 0,
        created_at: stamp,
      });
      for (const machineId of driver.assigned_machine_ids) {
        insertAssign.run(driver.id, machineId);
      }
    }
    for (const item of SEED_CHECK_ITEMS) {
      insertItem.run(item[0], item[1], item[2], item[3] ? 1 : 0);
    }

    const masterByCategory = new Map<string, CheckItemMaster[]>();
    const masterRows = db
      .prepare("SELECT * FROM check_items_master ORDER BY category, item_order")
      .all() as Record<string, unknown>[];
    for (const row of masterRows) {
      const mapped: CheckItemMaster = {
        id: Number(row.id),
        category: String(row.category),
        item_order: Number(row.item_order),
        check_item: String(row.check_item),
        critical_stop_work: asBool(row.critical_stop_work),
      };
      const list = masterByCategory.get(mapped.category) ?? [];
      list.push(mapped);
      masterByCategory.set(mapped.category, list);
    }

    const machineCategory = new Map(
      SEED_MACHINES.map((machine) => [machine.id, machine.category]),
    );

    for (const check of SEED_CHECKS) {
      insertCheck.run(
        check.id,
        check.date_time,
        check.machine_id,
        null,
        check.operator_name,
        check.engine_hours,
        check.overall_status,
        check.defect_flagged ? 1 : 0,
        check.defect_severity,
        check.notes,
      );
      const category = machineCategory.get(check.machine_id);
      const items = category ? masterByCategory.get(category) ?? [] : [];
      const flaggedOrder =
        "flagged_item_order" in check ? check.flagged_item_order : undefined;
      const flaggedResult =
        "flagged_result" in check ? check.flagged_result : undefined;
      const flaggedDescription =
        "flagged_description" in check ? check.flagged_description : undefined;
      for (const item of items) {
        const isFlagged = flaggedOrder === item.item_order;
        const result = isFlagged ? flaggedResult ?? "Green" : "Green";
        insertResult.run(
          check.id,
          item.id,
          item.item_order,
          item.check_item,
          result,
          result === "Orange" ? flaggedDescription ?? check.notes : null,
          result === "Red" ? check.defect_severity : null,
          result === "Red" ? flaggedDescription ?? check.notes : null,
          null,
        );
      }
    }

    for (const defect of SEED_DEFECTS) {
      let resultId: number | null = null;
      if (defect.check_id && defect.item_order != null) {
        const row = db
          .prepare(
            "SELECT id FROM check_item_results WHERE check_id = ? AND item_order = ?",
          )
          .get(defect.check_id, defect.item_order) as { id: number } | undefined;
        resultId = row?.id ?? null;
      }
      insertDefect.run(
        defect.id,
        defect.check_id,
        resultId,
        defect.item_order,
        defect.check_item,
        defect.reported_date,
        defect.machine_id,
        defect.reported_by,
        defect.description,
        defect.severity,
        defect.status,
        defect.resolved_date,
        defect.repair_cost_gbp,
        null,
        defect.rating,
      );
    }

    for (const job of SEED_JOBS) {
      insertJob.run(
        job.id,
        job.date,
        job.machine_id,
        job.job_site,
        job.hours_worked,
        job.fuel_cost_gbp,
        job.repair_parts_gbp,
        job.fitter_labour_gbp,
        job.notes,
      );
    }

    db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(
      "seeded_at",
      stamp,
    );
    db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(
      "company_name",
      "KPH Plant Hire · Fife",
    );
  });

  tx();
}

function demoSeedEnabled(db: SqliteDb): boolean {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'seed_demo'").get() as { value: string } | undefined;
  if (row) return row.value !== "false";
  return process.env.YARDCHECK_SEED_DEMO !== "false";
}

function ensureFleetExtensions(db: SqliteDb) {
  const stamp = nowIso();
  db.prepare(
    "UPDATE machines SET vehicle_class = 'Plant' WHERE vehicle_class IS NULL OR vehicle_class = ''",
  ).run();

  const insertItem = db.prepare(`
    INSERT OR IGNORE INTO check_items_master (category, item_order, check_item, critical_stop_work)
    VALUES (?, ?, ?, ?)
  `);
  for (const item of SEED_CHECK_ITEMS) {
    insertItem.run(item[0], item[1], item[2], item[3] ? 1 : 0);
  }

  const insertVehicle = db.prepare(`
    INSERT OR IGNORE INTO machines (
      id, name, vehicle_class, category, make_model, serial_no, registration,
      current_hours, last_service_hours, next_service_hours, current_mileage,
      loler_due_date, puwer_due_date, mot_due_date, service_due_date, pmi_due_date,
      pmi_6wk_due_date, status, created_at, updated_at
    ) VALUES (
      @id, @name, @vehicle_class, @category, @make_model, @serial_no, @registration,
      @current_hours, @last_service_hours, @next_service_hours, @current_mileage,
      @loler_due_date, @puwer_due_date, @mot_due_date, @service_due_date, @pmi_due_date,
      @pmi_6wk_due_date, @status, @created_at, @updated_at
    )
  `);
  if (!demoSeedEnabled(db)) return;
  for (const vehicle of SEED_ROAD_VEHICLES) {
    insertVehicle.run({
      ...vehicle,
      created_at: stamp,
      updated_at: stamp,
    });
  }

  const assign = db.prepare(
    "INSERT OR IGNORE INTO driver_machines (driver_id, machine_id) VALUES (?, ?)",
  );
  for (const driver of SEED_DRIVERS) {
    const exists = db.prepare("SELECT id FROM drivers WHERE id = ?").get(driver.id);
    if (!exists) continue;
    for (const machineId of driver.assigned_machine_ids) {
      const machine = db.prepare("SELECT id FROM machines WHERE id = ?").get(machineId);
      if (machine) assign.run(driver.id, machineId);
    }
    if (driver.client_email) {
      db.prepare(
        `UPDATE drivers
         SET client_email = ?
         WHERE id = ? AND (client_email IS NULL OR TRIM(client_email) = '')`,
      ).run(driver.client_email, driver.id);
    }
  }
}

function seedAuthAccounts(db: SqliteDb) {
  const credentials = getAuthCredentials();
  const office = db
    .prepare("SELECT id, password_hash, session_version FROM office_users WHERE email = ?")
    .get(SEED_OFFICE_USER.email) as
    | { id: number; password_hash: string; session_version: number }
    | undefined;
  const officeEmail = process.env.YARDCHECK_OFFICE_EMAIL?.trim() || SEED_OFFICE_USER.email;
  const officeRow = office ?? (db
    .prepare("SELECT id, password_hash, session_version FROM office_users WHERE email = ?")
    .get(officeEmail) as { id: number; password_hash: string; session_version: number } | undefined);
  if (!officeRow) {
    db.prepare(
      `INSERT INTO office_users (email, name, role, password_hash, session_version, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
    ).run(
      officeEmail,
      SEED_OFFICE_USER.name,
      SEED_OFFICE_USER.role,
      hashSecret(credentials?.officePassword || randomFallbackSecret()),
      nowIso(),
    );
  } else if (
    officeRow &&
    credentials?.officePassword &&
    !verifySecret(credentials.officePassword, officeRow.password_hash)
  ) {
    db.prepare(
      "UPDATE office_users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?",
    ).run(hashSecret(credentials.officePassword), officeRow.id);
  }

  if (!demoSeedEnabled(db)) return;
  for (const driver of SEED_DRIVERS) {
    const row = db
      .prepare("SELECT id, login_email, pin_hash, session_version FROM drivers WHERE id = ?")
      .get(driver.id) as
      | { id: string; login_email: string | null; pin_hash: string | null; session_version: number }
      | undefined;
    if (!row) continue;
    if (!row.login_email) {
      db.prepare("UPDATE drivers SET login_email = ? WHERE id = ?").run(
        driver.login_email,
        driver.id,
      );
    }
    const pin = credentials?.driverPins[driver.id];
    if (pin && (!row.pin_hash || !verifySecret(pin, row.pin_hash))) {
      db.prepare(
        "UPDATE drivers SET pin_hash = ?, session_version = session_version + 1 WHERE id = ?",
      ).run(hashSecret(pin), driver.id);
    }
  }
}

function randomFallbackSecret(): string {
  return `unusable-${Date.now()}-${Math.random()}`;
}

function seedDriverTickets(db: SqliteDb) {
  if (!demoSeedEnabled(db)) return;
  const insert = db.prepare(`
    INSERT OR IGNORE INTO driver_tickets (
      id, driver_id, ticket_type, title, card_number, expiry_date, photo_path, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
  `);
  const stamp = nowIso();
  for (const ticket of SEED_TICKETS) {
    const driver = db.prepare("SELECT id FROM drivers WHERE id = ?").get(ticket.driver_id);
    if (!driver) continue;
    insert.run(
      ticket.id,
      ticket.driver_id,
      ticket.ticket_type,
      ticket.title,
      ticket.card_number,
      ticket.expiry_date,
      stamp,
    );
  }
}

function daysAgoIso(days: number, hour = 8): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 15, 0, 0);
  return date.toISOString();
}

function seedServiceTracking(db: SqliteDb) {
  if (!demoSeedEnabled(db)) return;
  const machines = db.prepare("SELECT * FROM machines").all() as Record<string, unknown>[];
  const update = db.prepare(`
    UPDATE machines
    SET current_reading = ?, service_interval_units = ?, next_service_reading = ?, usage_unit = ?,
        current_hours = CASE WHEN ? = 'hours' THEN ? ELSE current_hours END,
        current_mileage = CASE WHEN ? = 'miles' THEN ? ELSE current_mileage END,
        next_service_hours = CASE WHEN ? = 'hours' THEN ? ELSE next_service_hours END,
        service_due_date = COALESCE(?, service_due_date)
    WHERE id = ?
  `);
  const insertReading = db.prepare(`
    INSERT INTO asset_readings (asset_id, reading, unit, recorded_at, source, driver_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const readingCount = db.prepare(
    "SELECT COUNT(*) AS n FROM asset_readings WHERE asset_id = ?",
  );

  for (const row of machines) {
    const machine = mapMachine(row);
    const suggestion = suggestServiceInterval(machine.make_model, machine.category);
    const unit = usageUnitFor(machine);
    const current =
      machine.current_reading ??
      (unit === "miles" ? Number(machine.current_mileage ?? 0) : Number(machine.current_hours ?? 0));
    let next = machine.next_service_reading;
    let interval = machine.service_interval_units ?? suggestion.interval_units;
    let serviceDue: string | null = null;

    const firstTimeV01 =
      machine.id === "KPH-V01" &&
      (machine.next_service_reading == null || machine.service_due_date === "2027-01-10");
    if (machine.id === "KPH-V02" && machine.mot_due_date === "2026-12-24") {
      db.prepare("UPDATE machines SET mot_due_date = ? WHERE id = ?").run("2027-04-24", machine.id);
    }
    if (firstTimeV01) {
      interval = 12500;
      next = current + 550;
      serviceDue = "2027-05-12";
    } else if (next == null) {
      if (unit === "hours" && machine.next_service_hours) {
        next = machine.next_service_hours;
      } else {
        next = current + Math.max(interval - 1800, 2200);
      }
    }

    if (
      machine.current_reading == null ||
      machine.service_interval_units == null ||
      machine.next_service_reading == null ||
      !machine.usage_unit ||
      firstTimeV01
    ) {
      update.run(
        current,
        interval,
        next,
        unit,
        unit,
        current,
        unit,
        current,
        unit,
        next,
        serviceDue,
        machine.id,
      );
    }

    const existing = (readingCount.get(machine.id) as { n: number }).n;
    if (existing > 0) continue;

    const weekly =
      machine.id === "KPH-V01" ? 420 : unit === "miles" ? (machine.vehicle_class === "Lorry" ? 780 : 260) : 18;
    const history = [28, 21, 14, 7, 0];
    history.forEach((days, index) => {
      const reading = Math.max(0, current - weekly * ((history.length - 1 - index) * 1));
      insertReading.run(
        machine.id,
        reading,
        unit,
        daysAgoIso(days, 7 + index),
        days === 0 ? "seed" : "seed_history",
        null,
      );
    });
  }
}

function seedFeedback(db: SqliteDb) {
  if (!demoSeedEnabled(db)) return;
  const insert = db.prepare(`
    INSERT OR IGNORE INTO app_feedback (
      id, user_id, user_name, user_role, category, message, page_path, photo_path, status, office_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?)
  `);
  const stamp = nowIso();
  for (const item of SEED_FEEDBACK) {
    insert.run(
      item.id,
      item.user_id,
      item.user_name,
      item.user_role,
      item.category,
      item.message,
      item.page_path,
      item.status,
      stamp,
    );
  }
}

function backfillPhase2(db: SqliteDb) {
  const items = db.prepare("SELECT id, category, item_order, section FROM check_items_master").all() as Array<{
    id: number;
    category: string;
    item_order: number;
    section: string | null;
  }>;
  const update = db.prepare("UPDATE check_items_master SET section = ?, display_order = ? WHERE id = ?");
  for (const item of items) {
    if (!item.section) {
      update.run(sectionForItem(item.category, item.item_order), item.item_order, item.id);
    }
  }
}

function initializeDatabase(db: SqliteDb) {
  db.pragma("busy_timeout = 15000");
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");

  const init = db.transaction(() => {
    migrate(db);
    seedIfEmpty(db);
    ensureFleetExtensions(db);
    seedAuthAccounts(db);
    seedDriverTickets(db);
    seedServiceTracking(db);
    seedFeedback(db);
    backfillPhase2(db);
  });
  // BEGIN IMMEDIATE serializes cold-start schema creation and seeding.
  init.immediate();
}

export function getDb(): SqliteDb {
  if (!globalForDb.yardcheckDb) {
    const db = new Database(dbPath());
    try {
      initializeDatabase(db);
    } catch (error) {
      db.close();
      throw error;
    }
    globalForDb.yardcheckDb = db;
  }
  return globalForDb.yardcheckDb;
}

function mapReading(row: Record<string, unknown>): AssetReading {
  return {
    id: Number(row.id),
    asset_id: String(row.asset_id),
    reading: Number(row.reading),
    unit: (row.unit as UsageUnit) || "hours",
    recorded_at: String(row.recorded_at),
    source: String(row.source),
    driver_id: (row.driver_id as string | null) ?? null,
  };
}

export function listAssetReadings(assetId: string): AssetReading[] {
  return (
    getDb()
      .prepare("SELECT * FROM asset_readings WHERE asset_id = ? ORDER BY recorded_at, id")
      .all(assetId) as Record<string, unknown>[]
  ).map(mapReading);
}

function withPrediction(machine: Machine, readings?: AssetReading[]): Machine {
  const points = readings ?? listAssetReadings(machine.id);
  return { ...machine, service_prediction: predictService(machine, points) };
}

function attachPredictions(machines: Machine[]): Machine[] {
  const rows = getDb()
    .prepare("SELECT * FROM asset_readings ORDER BY recorded_at, id")
    .all() as Record<string, unknown>[];
  const grouped = new Map<string, AssetReading[]>();
  for (const row of rows) {
    const reading = mapReading(row);
    const list = grouped.get(reading.asset_id) ?? [];
    list.push(reading);
    grouped.set(reading.asset_id, list);
  }
  return machines.map((machine) => withPrediction(machine, grouped.get(machine.id) ?? []));
}

export function recordAssetReading(input: {
  asset_id: string;
  reading: number;
  unit: UsageUnit;
  source: string;
  driver_id?: string | null;
  recorded_at?: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO asset_readings (asset_id, reading, unit, recorded_at, source, driver_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.asset_id,
      input.reading,
      input.unit,
      input.recorded_at ?? nowIso(),
      input.source,
      input.driver_id ?? null,
    );
}

export function latestChecksByMachine(): Map<string, LatestCheckSummary> {
  const rows = getDb()
    .prepare(
      `SELECT c.machine_id, c.id, c.date_time, c.operator_name, c.overall_status
       FROM prestart_checks c
       INNER JOIN (
         SELECT machine_id, MAX(date_time) AS max_time
         FROM prestart_checks
         GROUP BY machine_id
       ) latest ON latest.machine_id = c.machine_id AND latest.max_time = c.date_time
       ORDER BY c.id DESC`,
    )
    .all() as Array<{
    machine_id: string;
    id: string;
    date_time: string;
    operator_name: string;
    overall_status: LatestCheckSummary["overall_status"];
  }>;
  const map = new Map<string, LatestCheckSummary>();
  for (const row of rows) {
    if (map.has(row.machine_id)) continue;
    map.set(row.machine_id, {
      id: row.id,
      date_time: row.date_time,
      operator_name: row.operator_name,
      overall_status: row.overall_status,
    });
  }
  return map;
}

export function withLatestChecks(machines: Machine[]): Machine[] {
  const latest = latestChecksByMachine();
  return machines.map((machine) => ({
    ...machine,
    latest_check: latest.get(machine.id) ?? null,
  }));
}

export function listMachines(): Machine[] {
  return attachPredictions(
    (
      getDb()
        .prepare(
          "SELECT * FROM machines ORDER BY CASE vehicle_class WHEN 'Plant' THEN 0 WHEN 'Van' THEN 1 ELSE 2 END, id",
        )
        .all() as Record<string, unknown>[]
    ).map(mapMachine),
  );
}

export function saveVehicleCompliance(machineId: string, check: {
  registration: string;
  make: string | null;
  colour: string | null;
  fuel: string | null;
  tax_status: string | null;
  tax_due: string | null;
  mot_status: string | null;
  mot_due: string | null;
  mot_history?: string | null;
  checked_at: string;
  source: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO vehicle_compliance
       (machine_id, registration, make, colour, fuel, tax_status, tax_due, mot_status, mot_due, mot_history, checked_at, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(machine_id) DO UPDATE SET
         registration = excluded.registration,
         make = excluded.make,
         colour = excluded.colour,
         fuel = excluded.fuel,
         tax_status = excluded.tax_status,
         tax_due = excluded.tax_due,
         mot_status = excluded.mot_status,
         mot_due = excluded.mot_due,
         mot_history = excluded.mot_history,
         checked_at = excluded.checked_at,
         source = excluded.source`,
    )
    .run(
      machineId,
      check.registration,
      check.make,
      check.colour,
      check.fuel,
      check.tax_status,
      check.tax_due,
      check.mot_status,
      check.mot_due,
      check.mot_history ?? null,
      check.checked_at,
      check.source,
    );
}

export function getVehicleCompliance(machineId: string): Record<string, unknown> | null {
  return (
    (getDb().prepare("SELECT * FROM vehicle_compliance WHERE machine_id = ?").get(machineId) as
      | Record<string, unknown>
      | undefined) ?? null
  );
}

export function recordSetupLearning(input: {
  machineId: string;
  photoUrl?: string | null;
  guess: unknown;
  confirmed?: unknown;
  corrected: boolean;
  actorRole: string;
}): void {
  getDb()
    .prepare(
      `INSERT INTO machine_setup_learning
       (machine_id, photo_url, guess_json, confirmed_json, corrected, actor_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.machineId,
      input.photoUrl ?? null,
      JSON.stringify(input.guess),
      input.confirmed ? JSON.stringify(input.confirmed) : null,
      input.corrected ? 1 : 0,
      input.actorRole,
      nowIso(),
    );
}

export function recentSetupHints(limit = 8): string[] {
  const rows = getDb()
    .prepare(
      `SELECT guess_json, confirmed_json FROM machine_setup_learning
       WHERE confirmed_json IS NOT NULL
       ORDER BY id DESC LIMIT ?`,
    )
    .all(limit) as Array<{ guess_json: string; confirmed_json: string }>;
  return rows.map((row) => `Guess ${row.guess_json} was confirmed as ${row.confirmed_json}`);
}

export function getMachine(id: string): Machine | null {
  const row = getDb().prepare("SELECT * FROM machines WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? withPrediction(mapMachine(row)) : null;
}

export function createMachine(input: Omit<Machine, "created_at" | "updated_at">): Machine {
  const stamp = nowIso();
  const suggestion = suggestServiceInterval(input.make_model, input.category);
  const unit = input.usage_unit || usageUnitFor(input);
  const current =
    input.current_reading ??
    (unit === "miles" ? Number(input.current_mileage ?? 0) : Number(input.current_hours ?? 0));
  const interval = input.service_interval_units ?? suggestion.interval_units;
  const nextReading =
    input.next_service_reading ??
    (unit === "hours" ? Number(input.next_service_hours || current + interval) : current + interval);
  getDb()
    .prepare(
      `INSERT INTO machines (
        id, name, vehicle_class, category, make_model, serial_no, registration, current_hours, last_service_hours,
        next_service_hours, current_mileage, loler_due_date, puwer_due_date, mot_due_date,
        service_due_date, pmi_due_date, pmi_6wk_due_date, current_reading, service_interval_units,
        next_service_reading, usage_unit, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.id,
      input.name,
      input.vehicle_class || vehicleClassForCategory(input.category),
      input.category,
      input.make_model,
      input.serial_no,
      input.registration,
      unit === "hours" ? current : input.current_hours,
      input.last_service_hours,
      unit === "hours" ? nextReading : input.next_service_hours,
      unit === "miles" ? current : input.current_mileage,
      input.loler_due_date,
      input.puwer_due_date,
      input.mot_due_date,
      input.service_due_date,
      input.pmi_6wk_due_date ?? input.pmi_due_date,
      input.pmi_6wk_due_date ?? input.pmi_due_date,
      current,
      interval,
      nextReading,
      unit,
      input.status,
      stamp,
      stamp,
    );
  recordAssetReading({
    asset_id: input.id,
    reading: current,
    unit,
    source: "office",
  });
  return getMachine(input.id)!;
}

export function updateMachine(
  id: string,
  patch: Partial<Omit<Machine, "id" | "created_at" | "updated_at">>,
): Machine | null {
  const current = getMachine(id);
  if (!current) return null;
  const next = { ...current, updated_at: nowIso() };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      (next as Record<string, unknown>)[key] = value;
    }
  }
  const unit = (next.usage_unit as UsageUnit) || usageUnitFor(next);
  if (patch.current_reading != null) {
    if (unit === "miles") next.current_mileage = Number(patch.current_reading);
    else next.current_hours = Number(patch.current_reading);
  } else if (patch.current_mileage != null && unit === "miles") {
    next.current_reading = Number(patch.current_mileage);
  } else if (patch.current_hours != null && unit === "hours") {
    next.current_reading = Number(patch.current_hours);
  }
  if (patch.next_service_reading != null && unit === "hours") {
    next.next_service_hours = Number(patch.next_service_reading);
  } else if (patch.next_service_hours != null && unit === "hours") {
    next.next_service_reading = Number(patch.next_service_hours);
  }
  next.usage_unit = unit;
  getDb()
    .prepare(
      `UPDATE machines SET
        name = ?, vehicle_class = ?, category = ?, make_model = ?, serial_no = ?, registration = ?,
        current_hours = ?, last_service_hours = ?, next_service_hours = ?, current_mileage = ?,
        loler_due_date = ?, puwer_due_date = ?, mot_due_date = ?, service_due_date = ?,
        pmi_due_date = ?, pmi_6wk_due_date = ?, current_reading = ?, service_interval_units = ?,
        next_service_reading = ?, usage_unit = ?, status = ?, setup_status = ?, setup_guess = ?, tax_due_date = ?, updated_at = ?
      WHERE id = ?`,
    )
    .run(
      next.name,
      next.vehicle_class || vehicleClassForCategory(next.category),
      next.category,
      next.make_model,
      next.serial_no,
      next.registration,
      next.current_hours,
      next.last_service_hours,
      next.next_service_hours,
      next.current_mileage,
      next.loler_due_date,
      next.puwer_due_date,
      next.mot_due_date,
      next.service_due_date,
      next.pmi_6wk_due_date ?? next.pmi_due_date,
      next.pmi_6wk_due_date ?? next.pmi_due_date,
      next.current_reading ?? null,
      next.service_interval_units ?? null,
      next.next_service_reading ?? null,
      next.usage_unit ?? unit,
      next.status,
      next.setup_status ?? "confirmed",
      next.setup_guess ?? null,
      next.tax_due_date ?? null,
      next.updated_at,
      id,
    );
  if (
    patch.current_reading != null ||
    patch.current_mileage != null ||
    patch.current_hours != null
  ) {
    recordAssetReading({
      asset_id: id,
      reading: Number(next.current_reading ?? 0),
      unit,
      source: "office",
    });
  }
  return getMachine(id);
}

export function recordServiceEvent(input: {
  machineId: string;
  actorId: string;
  actorName: string;
  reading: number | null;
}): void {
  getDb()
    .prepare(
      `INSERT INTO service_events (machine_id, actor_id, actor_name, reading, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(input.machineId, input.actorId, input.actorName, input.reading, nowIso());
}

export function markMachineServiced(id: string): Machine | null {
  const machine = getMachine(id);
  if (!machine) return null;
  const suggestion = suggestServiceInterval(machine.make_model, machine.category);
  const interval = machine.service_interval_units ?? suggestion.interval_units;
  const current = Number(machine.current_reading ?? 0);
  const nextReading = current + interval;
  const today = todayDate();
  return updateMachine(id, {
    last_service_hours: machine.usage_unit === "hours" ? current : machine.last_service_hours,
    next_service_hours: machine.usage_unit === "hours" ? nextReading : machine.next_service_hours,
    next_service_reading: nextReading,
    service_interval_units: interval,
    service_due_date: addMonthsIso(today, suggestion.interval_months),
  });
}

export function deleteMachine(id: string): { ok: boolean; error?: string } {
  const checks = getDb()
    .prepare("SELECT COUNT(*) AS n FROM prestart_checks WHERE machine_id = ?")
    .get(id) as { n: number };
  const jobs = getDb()
    .prepare("SELECT COUNT(*) AS n FROM job_cost_log WHERE machine_id = ?")
    .get(id) as { n: number };
  const defects = getDb()
    .prepare("SELECT COUNT(*) AS n FROM defects WHERE machine_id = ?")
    .get(id) as { n: number };
  if (checks.n + jobs.n + defects.n > 0) {
    return {
      ok: false,
      error:
        "This machine has check, defect or cost history. Set it to Stopped instead of deleting.",
    };
  }
  const result = getDb().prepare("DELETE FROM machines WHERE id = ?").run(id);
  return { ok: result.changes > 0 };
}

export function listDrivers(): Driver[] {
  const db = getDb();
  return (db.prepare("SELECT * FROM drivers ORDER BY id").all() as Record<string, unknown>[]).map(
    (row) => mapDriver(db, row),
  );
}

export function getDriver(id: string): Driver | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM drivers WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapDriver(db, row) : null;
}

export function createDriver(input: {
  name: string;
  tickets_certs: string;
  primary_site: string;
  client_email?: string | null;
  login_email?: string | null;
  pin?: string | null;
  assigned_machine_ids?: string[];
}): Driver {
  const db = getDb();
  const id = nextPrefixedId(db, "drivers", "DRV-", 2);
  db.prepare(
    `INSERT INTO drivers (id, name, tickets_certs, primary_site, client_email, login_email, pin_hash, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  ).run(
    id,
    input.name,
    input.tickets_certs,
    input.primary_site,
    normalizeEmail(input.client_email),
    normalizeEmail(input.login_email),
    input.pin ? hashSecret(input.pin) : null,
    nowIso(),
  );
  setDriverMachines(id, input.assigned_machine_ids ?? []);
  return getDriver(id)!;
}

export function updateDriver(
  id: string,
  patch: Partial<
    Pick<Driver, "name" | "tickets_certs" | "primary_site" | "client_email" | "login_email" | "active">
  > & { pin?: string | null },
): Driver | null {
  const current = getDriver(id);
  if (!current) return null;
  const db = getDb();
  db.prepare(
    `UPDATE drivers SET name = ?, tickets_certs = ?, primary_site = ?, client_email = ?, login_email = ?, active = ? WHERE id = ?`,
  ).run(
    patch.name ?? current.name,
    patch.tickets_certs ?? current.tickets_certs,
    patch.primary_site ?? current.primary_site,
    patch.client_email !== undefined
      ? normalizeEmail(patch.client_email)
      : current.client_email,
    patch.login_email !== undefined
      ? normalizeEmail(patch.login_email)
      : current.login_email,
    (patch.active ?? current.active) ? 1 : 0,
    id,
  );
  if (patch.pin) {
    db.prepare(
      "UPDATE drivers SET pin_hash = ?, session_version = session_version + 1 WHERE id = ?",
    ).run(hashSecret(patch.pin), id);
  }
  if (patch.active === false) {
    db.prepare("UPDATE drivers SET session_version = session_version + 1 WHERE id = ?").run(id);
  }
  return getDriver(id);
}

export function getDriverAuthByEmail(email: string): {
  driver: Driver;
  pin_hash: string | null;
} | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM drivers WHERE lower(login_email) = lower(?)")
    .get(email.trim()) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    driver: mapDriver(db, row),
    pin_hash: row.pin_hash ? String(row.pin_hash) : null,
  };
}

export function getOfficeUserByEmail(email: string): {
  id: string;
  email: string;
  name: string;
  role: string;
  password_hash: string;
  session_version: number;
} | null {
  const row = getDb()
    .prepare("SELECT * FROM office_users WHERE lower(email) = lower(?)")
    .get(email.trim()) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: String(row.role),
    password_hash: String(row.password_hash),
    session_version: Number(row.session_version ?? 1),
  };
}

export function getOfficeSessionVersion(id: string): number {
  const row = getDb()
    .prepare("SELECT session_version FROM office_users WHERE id = ?")
    .get(id) as { session_version: number } | undefined;
  return Number(row?.session_version ?? 0);
}

export function getCheckByIdempotencyKey(key: string): PrestartCheckDetail | null {
  const row = getDb()
    .prepare("SELECT id FROM prestart_checks WHERE idempotency_key = ?")
    .get(key) as { id: string } | undefined;
  return row ? getCheck(row.id) : null;
}

export function recordUploadOwner(filename: string, ownerId: string, ownerRole: string): void {
  getDb()
    .prepare(
      `INSERT OR REPLACE INTO upload_files (filename, owner_id, owner_role, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(filename, ownerId, ownerRole, nowIso());
}

export function driverCanAccessUpload(driverId: string, filename: string): boolean {
  const owned = getDb()
    .prepare("SELECT owner_id FROM upload_files WHERE filename = ?")
    .get(filename) as { owner_id: string } | undefined;
  if (owned?.owner_id === driverId) return true;
  const needle = `%${filename}%`;
  const db = getDb();
  const checkPhoto = db
    .prepare(
      `SELECT 1 AS ok
       FROM check_item_results r
       JOIN prestart_checks c ON c.id = r.check_id
       WHERE c.driver_id = ? AND r.photo_url LIKE ?
       LIMIT 1`,
    )
    .get(driverId, needle);
  if (checkPhoto) return true;
  const ticketPhoto = db
    .prepare("SELECT 1 AS ok FROM driver_tickets WHERE driver_id = ? AND photo_path LIKE ? LIMIT 1")
    .get(driverId, needle);
  if (ticketPhoto) return true;
  const feedbackPhoto = db
    .prepare("SELECT 1 AS ok FROM app_feedback WHERE user_id = ? AND photo_path LIKE ? LIMIT 1")
    .get(driverId, needle);
  return Boolean(feedbackPhoto);
}

function normalizeEmail(value: string | null | undefined): string | null {
  const email = String(value ?? "").trim();
  return email ? email : null;
}

export function setDriverMachines(driverId: string, machineIds: string[]): Driver | null {
  const db = getDb();
  if (!getDriver(driverId)) return null;
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM driver_machines WHERE driver_id = ?").run(driverId);
    const insert = db.prepare(
      "INSERT INTO driver_machines (driver_id, machine_id) VALUES (?, ?)",
    );
    for (const machineId of machineIds) {
      if (getMachine(machineId)) insert.run(driverId, machineId);
    }
  });
  tx();
  return getDriver(driverId);
}

export function listCheckItems(category?: string): CheckItemMaster[] {
  const db = getDb();
  const rows = (
    category
      ? db
          .prepare(
            "SELECT * FROM check_items_master WHERE category = ? ORDER BY item_order",
          )
          .all(category)
      : db
          .prepare("SELECT * FROM check_items_master ORDER BY category, item_order")
          .all()
  ) as Record<string, unknown>[];
  return rows.map((row) => ({
    id: Number(row.id),
    category: String(row.category),
    item_order: Number(row.item_order),
    check_item: String(row.check_item),
    critical_stop_work: asBool(row.critical_stop_work),
    section: (row.section as string | null) ?? sectionForItem(String(row.category), Number(row.item_order)),
    item_key: `master:${Number(row.id)}`,
  }));
}

function mapCustomCheckItem(row: Record<string, unknown>): CustomCheckItem {
  return {
    id: Number(row.id),
    scope_type: row.scope_type as CustomCheckScope,
    scope_value: String(row.scope_value),
    label: String(row.label),
    category_group: String(row.category_group || "Office Custom Checks"),
    active: asBool(row.active),
    created_at: String(row.created_at),
    section: (row.section as string | null) ?? "walkaround",
  };
}

export function listCustomCheckItems(includeInactive = false): CustomCheckItem[] {
  const rows = (
    includeInactive
      ? getDb()
          .prepare("SELECT * FROM custom_check_items ORDER BY id DESC")
          .all()
      : getDb()
          .prepare("SELECT * FROM custom_check_items WHERE active = 1 ORDER BY id DESC")
          .all()
  ) as Record<string, unknown>[];
  return rows.map(mapCustomCheckItem);
}

export function getCustomCheckItem(id: number): CustomCheckItem | null {
  const row = getDb()
    .prepare("SELECT * FROM custom_check_items WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapCustomCheckItem(row) : null;
}

export function createCustomCheckItem(input: {
  scope_type: CustomCheckScope;
  scope_value: string;
  label: string;
  category_group?: string;
  active?: boolean;
}): CustomCheckItem {
  const info = getDb()
    .prepare(
      `INSERT INTO custom_check_items (
        scope_type, scope_value, label, category_group, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.scope_type,
      input.scope_value,
      input.label,
      input.category_group?.trim() || "Office Custom Checks",
      input.active === false ? 0 : 1,
      nowIso(),
    );
  return getCustomCheckItem(Number(info.lastInsertRowid))!;
}

export function updateCustomCheckItem(
  id: number,
  patch: Partial<Pick<CustomCheckItem, "label" | "category_group" | "active" | "scope_type" | "scope_value">>,
): CustomCheckItem | null {
  const current = getCustomCheckItem(id);
  if (!current) return null;
  getDb()
    .prepare(
      `UPDATE custom_check_items
       SET scope_type = ?, scope_value = ?, label = ?, category_group = ?, active = ?
       WHERE id = ?`,
    )
    .run(
      patch.scope_type ?? current.scope_type,
      patch.scope_value ?? current.scope_value,
      patch.label ?? current.label,
      patch.category_group ?? current.category_group,
      (patch.active ?? current.active) ? 1 : 0,
      id,
    );
  return getCustomCheckItem(id);
}

export function deleteCustomCheckItem(id: number): boolean {
  const result = getDb().prepare("DELETE FROM custom_check_items WHERE id = ?").run(id);
  return result.changes > 0;
}

export function listSheetItems(machine: Machine): CheckItemMaster[] {
  const master = listCheckItems(machine.category);
  const scope = customScopeForMachine(machine);
  const custom = listCustomCheckItems(false).filter(
    (item) =>
      (item.scope_type === "category" && item.scope_value === scope) ||
      (item.scope_type === "machine" && item.scope_value === machine.id),
  );
  const customItems: CheckItemMaster[] = custom
    .slice()
    .reverse()
    .map((item) => ({
      id: item.id,
      category: machine.category,
      item_order: 10000 + item.id,
      check_item: item.label,
      critical_stop_work: false,
      custom: true,
      category_group: item.category_group,
      section: item.section || "walkaround",
      item_key: `custom:${item.id}`,
    }));
  return [...master, ...customItems];
}

export function listChecksFiltered(filters: {
  machineId?: string;
  date?: string;
  result?: string;
  flag?: string;
  limit?: number;
  offset?: number;
}): { checks: PrestartCheck[]; total: number } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (filters.machineId) {
    clauses.push("c.machine_id = ?");
    params.push(filters.machineId);
  }
  if (filters.date) {
    clauses.push("substr(c.date_time, 1, 10) = ?");
    params.push(filters.date);
  }
  if (filters.result) {
    clauses.push("c.overall_status = ?");
    params.push(filters.result);
  }
  if (filters.flag === "worth_a_look") {
    clauses.push("c.review_flags IS NOT NULL AND c.review_flags != '' AND c.review_flags != '[]'");
    clauses.push("r.check_id IS NULL");
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const total = (
    getDb()
      .prepare(
        `SELECT COUNT(*) AS n FROM prestart_checks c
         LEFT JOIN check_review_audit r ON r.check_id = c.id
         ${where}`,
      )
      .get(...params) as { n: number }
  ).n;
  const limit = filters.limit ?? 50;
  const offset = filters.offset ?? 0;
  const rows = getDb()
    .prepare(
      `SELECT c.*, m.name AS machine_name, m.category AS machine_category,
              m.vehicle_class AS machine_vehicle_class,
              m.make_model AS machine_make_model,
              m.registration AS machine_registration,
              r.reviewed_at AS reviewed_at
       FROM prestart_checks c
       JOIN machines m ON m.id = c.machine_id
       LEFT JOIN check_review_audit r ON r.check_id = c.id
       ${where}
       ORDER BY c.date_time DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as Record<string, unknown>[];
  return { checks: rows.map(mapCheck), total };
}

export function markCheckReviewed(checkId: string, reviewedBy: string): void {
  getDb()
    .prepare(
      `INSERT INTO check_review_audit (check_id, reviewed_by, reviewed_at)
       VALUES (?, ?, ?)
       ON CONFLICT(check_id) DO UPDATE SET reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at`,
    )
    .run(checkId, reviewedBy, nowIso());
}

export function listAllDriverTickets(): Array<DriverTicket & { driver_name?: string }> {
  const rows = getDb()
    .prepare(
      `SELECT t.*, d.name AS driver_name
       FROM driver_tickets t
       JOIN drivers d ON d.id = t.driver_id
       ORDER BY t.expiry_date, t.id`,
    )
    .all() as Record<string, unknown>[];
  return rows.map((row) => ({ ...mapTicket(row), driver_name: String(row.driver_name) }));
}

export function listChecks(limit = 50): PrestartCheck[] {
  const rows = getDb()
    .prepare(
      `SELECT c.*, m.name AS machine_name, m.category AS machine_category,
              m.vehicle_class AS machine_vehicle_class,
              m.make_model AS machine_make_model,
              m.registration AS machine_registration
       FROM prestart_checks c
       JOIN machines m ON m.id = c.machine_id
       ORDER BY c.date_time DESC
       LIMIT ?`,
    )
    .all(limit) as Record<string, unknown>[];
  return rows.map(mapCheck);
}

export function getCheck(id: string): PrestartCheckDetail | null {
  const row = getDb()
    .prepare(
      `SELECT c.*, m.name AS machine_name, m.category AS machine_category,
              m.vehicle_class AS machine_vehicle_class,
              m.make_model AS machine_make_model,
              m.registration AS machine_registration,
              r.reviewed_at AS reviewed_at
       FROM prestart_checks c
       JOIN machines m ON m.id = c.machine_id
       LEFT JOIN check_review_audit r ON r.check_id = c.id
       WHERE c.id = ?`,
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  const items = (
    getDb()
      .prepare(
        "SELECT * FROM check_item_results WHERE check_id = ? ORDER BY item_order",
      )
      .all(id) as Record<string, unknown>[]
  ).map(mapItem);
  return { ...mapCheck(row), items };
}

export function submitCheck(payload: CheckSubmitPayload): PrestartCheckDetail {
  const db = getDb();
  const idempotencyKey = payload.idempotency_key?.trim() || "";
  if (idempotencyKey) {
    const existing = getCheckByIdempotencyKey(idempotencyKey);
    if (existing) return existing;
  }
  const machine = getMachine(payload.machine_id);
  if (!machine) {
    throw new Error("Machine not found");
  }
  if (!payload.operator_name?.trim()) {
    throw new Error("Operator name is required");
  }
  if (!Number.isFinite(payload.engine_hours) || payload.engine_hours < 0) {
    throw new Error(
      isRoadVehicle(machine.vehicle_class)
        ? "Odometer reading must be a valid number"
        : "Engine hours must be a valid number",
    );
  }
  const currentReading =
    machine.current_reading ??
    (isRoadVehicle(machine.vehicle_class)
      ? Number(machine.current_mileage ?? 0)
      : Number(machine.current_hours ?? 0));
  if (payload.engine_hours < currentReading) {
    throw new Error(
      isRoadVehicle(machine.vehicle_class)
        ? `Odometer reading cannot be lower than the last recorded ${currentReading} miles`
        : `Engine hours cannot be lower than the last recorded ${currentReading} hours`,
    );
  }
  const master = listSheetItems(machine);
  if (payload.items.length !== master.length) {
    throw new Error("Every check item on this machine's sheet must be answered");
  }

  const byOrder = new Map(payload.items.map((item) => [item.item_order, item]));
  for (const item of master) {
    const answer = byOrder.get(item.item_order);
    if (!answer) throw new Error(`Missing answer for item ${item.item_order}`);
    if (!answer.result || !["Green", "Orange", "Red", "NA"].includes(answer.result)) {
      throw new Error(`Item ${item.item_order} has not been answered`);
    }
    if (item.critical_stop_work && answer.result === "NA") {
      throw new Error(`Critical item ${item.item_order} cannot be marked N/A`);
    }
    if (answer.result === "Orange" || answer.result === "Red") {
      const generated = defectDescription({
        reason: answer.reason_code,
        note: answer.result === "Orange" ? answer.orange_note : answer.red_description,
        photo: Boolean(answer.photo_url?.trim()),
        cannotPhoto: Boolean(answer.cannot_photo),
      });
      if (answer.result === "Orange" && !answer.orange_note?.trim() && !generated) {
        throw new Error(`Orange item ${item.item_order} needs a watchlist note`);
      }
      if (answer.result === "Orange" && !answer.orange_note?.trim()) {
        answer.orange_note = generated;
      }
      if (answer.result === "Red") {
        if (!answer.red_description?.trim() && !generated) {
          throw new Error(`Red item ${item.item_order} needs a defect description`);
        }
        if (!answer.red_description?.trim()) answer.red_description = generated;
        if (
          answer.red_severity !== "Safe to use" &&
          answer.red_severity !== "Stop work immediately"
        ) {
          throw new Error(`Red item ${item.item_order} needs a severity`);
        }
      }
      if (answer.photo_url?.startsWith("blob:")) {
        throw new Error("Photo uploads must finish before the check is saved");
      }
    }
  }

  if (payload.schema_version === 2) {
    if (!payload.machine_photo_url && !payload.machine_photo_missing_reason) {
      throw new Error("Take a photo of the machine, or say why you cannot");
    }
    if (payload.spot_item_key) {
      const spot = master.find((item) => item.item_key === payload.spot_item_key);
      const answer = spot ? byOrder.get(spot.item_order) : undefined;
      if (!spot || !answer || answer.answer_source !== "individual") {
        throw new Error("Answer the spot check yourself before submitting");
      }
    }
  }

  const hasStop = payload.items.some(
    (item) => item.result === "Red" && item.red_severity === "Stop work immediately",
  );
  const hasRed = payload.items.some((item) => item.result === "Red");
  const hasOrange = payload.items.some((item) => item.result === "Orange");
  const overall = hasRed ? "Red" : hasOrange ? "Orange" : "Green";
  const worstSeverity = hasStop
    ? "Stop work immediately"
    : hasRed
      ? "Safe to use"
      : null;

    const checkId = nextPrefixedId(db, "prestart_checks", "CHK-", 4);
  const stamp = nowIso();
  const submittedAt = (() => {
    if (!payload.submitted_at) return stamp;
    const client = new Date(payload.submitted_at).getTime();
    if (!Number.isFinite(client)) return stamp;
    const delta = client - Date.now();
    if (delta > 5 * 60 * 1000 || delta < -7 * 24 * 60 * 60 * 1000) return stamp;
    return new Date(client).toISOString();
  })();

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO prestart_checks (
        id, date_time, machine_id, driver_id, operator_name, engine_hours,
        overall_status, defect_flagged, defect_severity, notes, idempotency_key
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      checkId,
      submittedAt,
      payload.machine_id,
      payload.driver_id ?? null,
      payload.operator_name.trim(),
      payload.engine_hours,
      overall,
      hasRed ? 1 : 0,
      worstSeverity,
      payload.notes?.trim() || null,
      idempotencyKey || null,
    );

    const insertResult = db.prepare(`
      INSERT INTO check_item_results (
        check_id, master_item_id, item_order, check_item, result,
        orange_note, red_severity, red_description, photo_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertDefect = db.prepare(`
      INSERT INTO defects (
        id, check_id, check_item_result_id, item_order, check_item, reported_date,
        machine_id, reported_by, description, severity, status, resolved_date,
        repair_cost_gbp, photo_url, rating
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', NULL, NULL, ?, ?)
    `);

    for (const item of master) {
      const answer = byOrder.get(item.item_order)!;
      const photo =
        answer.result === "Green" || answer.result === "NA"
          ? null
          : answer.photo_url?.trim() || null;
      const info = insertResult.run(
        checkId,
        item.custom ? null : item.id,
        item.item_order,
        item.check_item,
        answer.result,
        answer.result === "Orange" ? answer.orange_note?.trim() || null : null,
        answer.result === "Red" ? answer.red_severity : null,
        answer.result === "Red" ? answer.red_description?.trim() || null : null,
        photo,
      );
      if (
        (answer.result === "Red" || answer.result === "Orange") &&
        answer.answer_source !== "existing_defect"
      ) {
        const defectId = nextPrefixedId(db, "defects", "DEF-", 3);
        insertDefect.run(
          defectId,
          checkId,
          Number(info.lastInsertRowid),
          item.item_order,
          item.check_item,
          stamp,
          payload.machine_id,
          payload.operator_name.trim(),
          answer.result === "Red"
            ? answer.red_description!.trim()
            : answer.orange_note!.trim(),
          answer.result === "Red" ? answer.red_severity : "Safe to use",
          photo,
          answer.result === "Red" ? "Red" : "Orange",
        );
      }
    }

    const unit = usageUnitFor(machine);
    if (isRoadVehicle(machine.vehicle_class)) {
      db.prepare(
        "UPDATE machines SET current_mileage = ?, current_reading = ?, usage_unit = ?, status = ?, updated_at = ? WHERE id = ?",
      ).run(
        payload.engine_hours,
        payload.engine_hours,
        unit,
        hasStop ? "Stopped" : machine.status,
        stamp,
        payload.machine_id,
      );
    } else {
      db.prepare(
        "UPDATE machines SET current_hours = ?, current_reading = ?, usage_unit = ?, status = ?, updated_at = ? WHERE id = ?",
      ).run(
        payload.engine_hours,
        payload.engine_hours,
        unit,
        hasStop ? "Stopped" : machine.status,
        stamp,
        payload.machine_id,
      );
    }
    db.prepare(
      `INSERT INTO asset_readings (asset_id, reading, unit, recorded_at, source, driver_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      payload.machine_id,
      payload.engine_hours,
      unit,
      stamp,
      "check_sheet",
      payload.driver_id ?? null,
    );

    const itemCount = master.length;
    const flags: string[] = [];
    if (payload.schema_version === 2) {
      if (!payload.machine_photo_url) flags.push("machine_photo_missing");
      if (payload.duration_seconds == null) flags.push("timing_missing");
      else if (payload.duration_seconds < worthALookThreshold(itemCount)) flags.push("quick_check");
      if (submittedAt === stamp && payload.submitted_at) flags.push("submitted_time_adjusted");
    }
    db.prepare(
      `UPDATE prestart_checks
       SET schema_version = ?, machine_photo_url = ?, machine_photo_missing_reason = ?,
           spot_item_key = ?, started_at = ?, received_at = ?, duration_seconds = ?, review_flags = ?
       WHERE id = ?`,
    ).run(
      payload.schema_version ?? 1,
      payload.machine_photo_url ?? null,
      payload.machine_photo_missing_reason ?? null,
      payload.spot_item_key ?? null,
      payload.started_at ?? null,
      stamp,
      payload.duration_seconds ?? null,
      flags.length ? JSON.stringify(flags) : null,
      checkId,
    );
    for (const review of payload.defect_reviews ?? []) {
      const defect = db
        .prepare("SELECT id, machine_id, status FROM defects WHERE id = ?")
        .get(review.defect_id) as { id: string; machine_id: string; status: string } | undefined;
      if (!defect || defect.machine_id !== payload.machine_id) {
        throw new Error("That defect does not belong to this machine");
      }
      db.prepare(
        `INSERT OR IGNORE INTO defect_reviews (defect_id, check_id, outcome, created_at)
         VALUES (?, ?, ?, ?)`,
      ).run(review.defect_id, checkId, review.outcome, stamp);
    }
  });

  tx();
  return getCheck(checkId)!;
}

export function listDefects(filters?: {
  rating?: "Red" | "Orange";
  status?: "Open" | "Resolved";
  workflow?: string;
}): Defect[] {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (filters?.rating) {
    clauses.push("d.rating = ?");
    params.push(filters.rating);
  }
  if (filters?.status) {
    clauses.push("d.status = ?");
    params.push(filters.status);
  }
  if (filters?.workflow) {
    clauses.push("d.workflow_status = ?");
    params.push(filters.workflow);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = getDb()
    .prepare(
      `SELECT d.*, m.name AS machine_name
       FROM defects d
       JOIN machines m ON m.id = d.machine_id
       ${where}
       ORDER BY d.reported_date DESC, d.id DESC`,
    )
    .all(...params) as Record<string, unknown>[];
  return rows.map(mapDefect);
}

export function transitionDefect(input: {
  id: string;
  action: "mark_fixed" | "sign_off" | "send_back";
  expectedStatus?: string;
  actorId: string;
  actorName: string;
  fitterName?: string;
  note?: string;
  photoUrl?: string;
  repairCost?: number | null;
}): Defect {
  const db = getDb();
  const tx = db.transaction(() => {
    const row = db.prepare("SELECT * FROM defects WHERE id = ?").get(input.id) as Record<string, unknown> | undefined;
    if (!row) throw new Error("Defect not found");
    const current = String(row.workflow_status || (row.status === "Resolved" ? "signed_off" : "reported"));
    if (input.expectedStatus && input.expectedStatus !== current) {
      const error = new Error("This defect changed. Refresh and try again.") as Error & { status?: number };
      error.status = 409;
      throw error;
    }
    const stamp = nowIso();
    let next = current;
    if (input.action === "mark_fixed") {
      if (current !== "reported") throw Object.assign(new Error("Only a reported defect can be marked fixed"), { status: 409 });
      if (!input.fitterName?.trim()) throw new Error("Enter the fitter name");
      next = "fixed";
      db.prepare(
        `UPDATE defects SET workflow_status = 'fixed', fitter_name = ?, fixed_at = ?, fixed_note = ?, fixed_photo_url = ? WHERE id = ?`,
      ).run(input.fitterName.trim(), stamp, input.note?.trim() || null, input.photoUrl || null, input.id);
    } else if (input.action === "send_back") {
      if (current !== "fixed") throw Object.assign(new Error("Only a fixed defect can be sent back"), { status: 409 });
      next = "reported";
      db.prepare(`UPDATE defects SET workflow_status = 'reported', status = 'Open' WHERE id = ?`).run(input.id);
    } else if (input.action === "sign_off") {
      if (current !== "fixed") throw Object.assign(new Error("Sign off a defect after the fitter has fixed it"), { status: 409 });
      next = "signed_off";
      db.prepare(
        `UPDATE defects SET workflow_status = 'signed_off', status = 'Resolved', resolved_date = ?, signed_off_by = ?, signed_off_at = ?, repair_cost_gbp = ? WHERE id = ?`,
      ).run(todayDate(), input.actorName, stamp, input.repairCost ?? row.repair_cost_gbp ?? null, input.id);
      if (row.rating === "Red" && row.severity === "Stop work immediately") {
        const remaining = db
          .prepare(
            `SELECT COUNT(*) AS n FROM defects
             WHERE machine_id = ? AND status = 'Open' AND rating = 'Red' AND severity = 'Stop work immediately'`,
          )
          .get(String(row.machine_id)) as { n: number };
        if (remaining.n === 0) {
          db.prepare("UPDATE machines SET status = 'In service', updated_at = ? WHERE id = ?").run(stamp, String(row.machine_id));
        }
      }
    } else {
      throw new Error("Unknown defect action");
    }
    db.prepare(
      `INSERT INTO defect_events (defect_id, action, from_status, to_status, actor_id, actor_name, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(input.id, input.action, current, next, input.actorId, input.actorName, input.note?.trim() || null, stamp);
  });
  tx();
  const updated = db
    .prepare(`SELECT d.*, m.name AS machine_name FROM defects d JOIN machines m ON m.id = d.machine_id WHERE d.id = ?`)
    .get(input.id) as Record<string, unknown>;
  return mapDefect(updated);
}

export function machineHasOpenStopWork(machineId: string): boolean {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS n FROM defects
       WHERE machine_id = ? AND status = 'Open' AND rating = 'Red' AND severity = 'Stop work immediately'`,
    )
    .get(machineId) as { n: number };
  return row.n > 0;
}

export function resolveDefect(
  id: string,
  repairCost?: number | null,
): Defect | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM defects WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  const stamp = todayDate();
  db.prepare(
    `UPDATE defects SET status = 'Resolved', resolved_date = ?, repair_cost_gbp = ? WHERE id = ?`,
  ).run(stamp, repairCost ?? row.repair_cost_gbp ?? null, id);

  if (row.rating === "Red" && row.severity === "Stop work immediately") {
    const remaining = db
      .prepare(
        `SELECT COUNT(*) AS n FROM defects
         WHERE machine_id = ? AND status = 'Open' AND rating = 'Red'
           AND severity = 'Stop work immediately'`,
      )
      .get(String(row.machine_id)) as { n: number };
    if (remaining.n === 0) {
      db.prepare(
        "UPDATE machines SET status = 'In service', updated_at = ? WHERE id = ?",
      ).run(nowIso(), String(row.machine_id));
    }
  }

  const updated = db
    .prepare(
      `SELECT d.*, m.name AS machine_name
       FROM defects d JOIN machines m ON m.id = d.machine_id
       WHERE d.id = ?`,
    )
    .get(id) as Record<string, unknown>;
  return mapDefect(updated);
}

export function listJobs(): JobCost[] {
  const rows = getDb()
    .prepare(
      `SELECT j.*, m.name AS machine_name
       FROM job_cost_log j
       JOIN machines m ON m.id = j.machine_id
       ORDER BY j.date DESC, j.id DESC`,
    )
    .all() as Record<string, unknown>[];
  return rows.map(mapJob);
}

export function createJob(input: {
  date: string;
  machine_id: string;
  job_site: string;
  hours_worked: number;
  fuel_cost_gbp: number;
  repair_parts_gbp: number;
  fitter_labour_gbp: number;
  notes?: string | null;
}): JobCost {
  if (!getMachine(input.machine_id)) throw new Error("Machine not found");
  const db = getDb();
  const id = nextPrefixedId(db, "job_cost_log", "JOB-", 3);
  db.prepare(
    `INSERT INTO job_cost_log (
      id, date, machine_id, job_site, hours_worked, fuel_cost_gbp,
      repair_parts_gbp, fitter_labour_gbp, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.date,
    input.machine_id,
    input.job_site,
    input.hours_worked,
    input.fuel_cost_gbp,
    input.repair_parts_gbp,
    input.fitter_labour_gbp,
    input.notes ?? null,
  );
  return listJobs().find((job) => job.id === id)!;
}

export function costingSummary(): {
  jobs: JobCost[];
  by_machine: MachineCostSummary[];
  totals: MachineCostSummary;
} {
  const jobs = listJobs();
  const machines = listMachines();
  const by_machine = machines.map((machine) => {
    const rows = jobs.filter((job) => job.machine_id === machine.id);
    const hours = rows.reduce((sum, job) => sum + job.hours_worked, 0);
    const fuel = rows.reduce((sum, job) => sum + job.fuel_cost_gbp, 0);
    const parts = rows.reduce((sum, job) => sum + job.repair_parts_gbp, 0);
    const labour = rows.reduce((sum, job) => sum + job.fitter_labour_gbp, 0);
    const total = fuel + parts + labour;
    return {
      machine_id: machine.id,
      machine_name: machine.name,
      hours_worked: hours,
      fuel_cost_gbp: fuel,
      repair_parts_gbp: parts,
      fitter_labour_gbp: labour,
      total_cost_gbp: total,
      cost_per_hour: hours > 0 ? total / hours : null,
    };
  });
  const hours = by_machine.reduce((sum, row) => sum + row.hours_worked, 0);
  const fuel = by_machine.reduce((sum, row) => sum + row.fuel_cost_gbp, 0);
  const parts = by_machine.reduce((sum, row) => sum + row.repair_parts_gbp, 0);
  const labour = by_machine.reduce((sum, row) => sum + row.fitter_labour_gbp, 0);
  const total = fuel + parts + labour;
  return {
    jobs,
    by_machine,
    totals: {
      machine_id: "ALL",
      machine_name: "All fleet",
      hours_worked: hours,
      fuel_cost_gbp: fuel,
      repair_parts_gbp: parts,
      fitter_labour_gbp: labour,
      total_cost_gbp: total,
      cost_per_hour: hours > 0 ? total / hours : null,
    },
  };
}

function daysUntil(dateStr: string, today: Date): number {
  const due = new Date(`${dateStr}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - start.getTime()) / 86400000);
}

function dateBucket(days: number): ComplianceAlert["bucket"] | null {
  if (days < 0) return "overdue";
  if (days <= 7) return "due_7";
  if (days <= 14) return "due_14";
  if (days <= 30) return "due_30";
  return null;
}

function hoursBucket(remaining: number): ComplianceAlert["bucket"] | null {
  if (remaining <= 0) return "overdue";
  if (remaining <= 56) return "due_7";
  if (remaining <= 112) return "due_14";
  if (remaining <= 240) return "due_30";
  return null;
}

export function listComplianceAlerts(): ComplianceAlert[] {
  const today = new Date();
  const alerts: ComplianceAlert[] = [];
  for (const machine of listMachines()) {
    if (machine.vehicle_class === "Plant" && machine.loler_due_date) {
      const days = daysUntil(machine.loler_due_date, today);
      const bucket = dateBucket(days);
      if (bucket) {
        alerts.push({
          machine_id: machine.id,
          machine_name: machine.name,
          kind: "LOLER",
          bucket,
          due_label: machine.loler_due_date,
          detail:
            days < 0
              ? `LOLER overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`
              : `LOLER due in ${days} day${days === 1 ? "" : "s"}`,
        });
      }
    }
    if (machine.vehicle_class === "Plant" && machine.puwer_due_date) {
      const days = daysUntil(machine.puwer_due_date, today);
      const bucket = dateBucket(days);
      if (bucket) {
        alerts.push({
          machine_id: machine.id,
          machine_name: machine.name,
          kind: "PUWER",
          bucket,
          due_label: machine.puwer_due_date,
          detail:
            days < 0
              ? `PUWER overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`
              : `PUWER due in ${days} day${days === 1 ? "" : "s"}`,
        });
      }
    }
    if (machine.vehicle_class === "Plant") {
      if (machine.service_due_date) {
        const days = daysUntil(machine.service_due_date, today);
        const bucket = dateBucket(days);
        if (bucket) {
          alerts.push({
            machine_id: machine.id,
            machine_name: machine.name,
            kind: "SERVICE",
            bucket,
            due_label: machine.service_due_date,
            detail:
              days < 0
                ? `Service overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`
                : `Service due in ${days} day${days === 1 ? "" : "s"}`,
          });
        }
      }
      const remaining = machine.next_service_hours - machine.current_hours;
      const bucket = hoursBucket(remaining);
      if (bucket) {
        alerts.push({
          machine_id: machine.id,
          machine_name: machine.name,
          kind: "SERVICE",
          bucket,
          due_label: `${machine.next_service_hours} h`,
          detail:
            remaining <= 0
              ? `Service overdue by ${Math.abs(remaining)} hours`
              : `Service due in ${remaining} hours`,
        });
      }
    } else {
      const dateAlerts: { kind: ComplianceAlert["kind"]; date: string | null; label: string }[] = [
        { kind: "MOT", date: machine.mot_due_date, label: "MOT" },
        { kind: "SERVICE", date: machine.service_due_date, label: "Service" },
        {
          kind: "PMI",
          date: machine.vehicle_class === "Lorry" ? machine.pmi_6wk_due_date ?? machine.pmi_due_date : null,
          label: "6-weekly PMI",
        },
      ];
      for (const item of dateAlerts) {
        if (!item.date) continue;
        const days = daysUntil(item.date, today);
        const bucket = dateBucket(days);
        if (!bucket) continue;
        alerts.push({
          machine_id: machine.id,
          machine_name: machine.name,
          kind: item.kind,
          bucket,
          due_label: item.date,
          detail:
            days < 0
              ? `${item.label} overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"}`
              : `${item.label} due in ${days} day${days === 1 ? "" : "s"}`,
        });
      }
    }
  }
  const order = { overdue: 0, due_7: 1, due_14: 2, due_30: 3 };
  return alerts.sort(
    (a, b) => order[a.bucket] - order[b.bucket] || a.machine_id.localeCompare(b.machine_id),
  );
}

function machineIsCompliant(machine: Machine, alerts: ComplianceAlert[]): boolean {
  if (machine.status === "Stopped") return false;
  return !alerts.some(
    (alert) => alert.machine_id === machine.id && alert.bucket === "overdue",
  );
}

export function dashboardStats(): DashboardStats {
  const machines = listMachines();
  const alerts = listComplianceAlerts();
  const openRed = listDefects({ rating: "Red", status: "Open" });
  const orange = listDefects({ rating: "Orange", status: "Open" });
  const compliant = machines.filter((machine) => machineIsCompliant(machine, alerts)).length;
  const month = todayDate().slice(0, 7);
  const monthly = listJobs()
    .filter((job) => job.date.startsWith(month))
    .reduce((sum, job) => sum + job.repair_parts_gbp + job.fitter_labour_gbp, 0);
  const resolvedThisMonth = listDefects({ status: "Resolved" })
    .filter((defect) => (defect.resolved_date ?? "").startsWith(month))
    .reduce((sum, defect) => sum + (defect.repair_cost_gbp ?? 0), 0);

  return {
    fleet_count: machines.length,
    in_service_count: machines.filter((machine) => machine.status === "In service").length,
    stopped_count: machines.filter((machine) => machine.status === "Stopped").length,
    compliance_pct: machines.length
      ? Math.round((compliant / machines.length) * 100)
      : 100,
    open_red_defects: openRed.length,
    orange_watchlist: orange.length,
    loler_overdue: alerts.filter((alert) => alert.kind === "LOLER" && alert.bucket === "overdue")
      .length,
    loler_due_soon: alerts.filter(
      (alert) =>
        alert.kind === "LOLER" &&
        (alert.bucket === "due_7" || alert.bucket === "due_14" || alert.bucket === "due_30"),
    ).length,
    monthly_maintenance_spend: monthly + resolvedThisMonth,
    recent_checks: listChecks(8),
  };
}

export function createSubscription(input: {
  plan_id: string;
  email: string;
  company_name?: string;
  mode: string;
  status: string;
}) {
  const stamp = nowIso();
  const info = getDb()
    .prepare(
      `INSERT INTO subscriptions (plan_id, email, company_name, status, mode, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.plan_id,
      input.email,
      input.company_name ?? null,
      input.status,
      input.mode,
      stamp,
    );
  return {
    id: Number(info.lastInsertRowid),
    ...input,
    created_at: stamp,
  };
}

export function latestSubscription() {
  return (
    (getDb()
      .prepare("SELECT * FROM subscriptions ORDER BY id DESC LIMIT 1")
      .get() as Record<string, unknown> | undefined) ?? null
  );
}

export function ticketStatus(expiryDate: string | null | undefined, today = new Date()): TicketStatus {
  if (!expiryDate) return "VALID";
  const due = new Date(`${expiryDate}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((due.getTime() - start.getTime()) / 86400000);
  if (days < 0) return "EXPIRED";
  if (days <= 30) return "EXPIRING SOON";
  return "VALID";
}

function mapTicket(row: Record<string, unknown>): DriverTicket {
  const expiry = (row.expiry_date as string | null) ?? null;
  return {
    id: String(row.id),
    driver_id: String(row.driver_id),
    ticket_type: String(row.ticket_type),
    title: String(row.title),
    card_number: (row.card_number as string | null) ?? null,
    expiry_date: expiry,
    photo_path: (row.photo_path as string | null) ?? null,
    created_at: String(row.created_at),
    status: ticketStatus(expiry),
  };
}

export function listDriverTickets(driverId: string): DriverTicket[] {
  return (
    getDb()
      .prepare("SELECT * FROM driver_tickets WHERE driver_id = ? ORDER BY expiry_date, id")
      .all(driverId) as Record<string, unknown>[]
  ).map(mapTicket);
}

export function getDriverTicket(id: string): DriverTicket | null {
  const row = getDb().prepare("SELECT * FROM driver_tickets WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapTicket(row) : null;
}

export function createDriverTicket(input: {
  driver_id: string;
  ticket_type: string;
  title: string;
  card_number?: string | null;
  expiry_date?: string | null;
  photo_path?: string | null;
}): DriverTicket {
  const db = getDb();
  const id = nextPrefixedId(db, "driver_tickets", "TKT-", 4);
  db.prepare(
    `INSERT INTO driver_tickets (
      id, driver_id, ticket_type, title, card_number, expiry_date, photo_path, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.driver_id,
    input.ticket_type,
    input.title,
    input.card_number?.trim() || null,
    input.expiry_date?.trim() || null,
    input.photo_path?.trim() || null,
    nowIso(),
  );
  return getDriverTicket(id)!;
}

export function deleteDriverTicket(driverId: string, ticketId: string): boolean {
  const result = getDb()
    .prepare("DELETE FROM driver_tickets WHERE id = ? AND driver_id = ?")
    .run(ticketId, driverId);
  return result.changes > 0;
}

function mapFeedback(row: Record<string, unknown>): AppFeedback {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    user_name: String(row.user_name),
    user_role: row.user_role === "office" ? "office" : "driver",
    category: String(row.category),
    message: String(row.message),
    page_path: (row.page_path as string | null) ?? null,
    photo_path: (row.photo_path as string | null) ?? null,
    status: (["NEW", "REVIEWED", "DONE"].includes(String(row.status))
      ? String(row.status)
      : "NEW") as FeedbackStatus,
    office_note: (row.office_note as string | null) ?? null,
    created_at: String(row.created_at),
  };
}

export function listFeedback(): AppFeedback[] {
  return (
    getDb()
      .prepare("SELECT * FROM app_feedback ORDER BY created_at DESC, id DESC")
      .all() as Record<string, unknown>[]
  ).map(mapFeedback);
}

export function feedbackCounts(): Record<FeedbackStatus, number> {
  const counts: Record<FeedbackStatus, number> = { NEW: 0, REVIEWED: 0, DONE: 0 };
  const rows = getDb()
    .prepare("SELECT status, COUNT(*) AS n FROM app_feedback GROUP BY status")
    .all() as { status: string; n: number }[];
  for (const row of rows) {
    if (row.status === "NEW" || row.status === "REVIEWED" || row.status === "DONE") {
      counts[row.status] = row.n;
    }
  }
  return counts;
}

export function createFeedback(input: {
  user_id: string;
  user_name: string;
  user_role: "driver" | "office";
  category: string;
  message: string;
  page_path?: string | null;
  photo_path?: string | null;
}): AppFeedback {
  const db = getDb();
  const id = nextPrefixedId(db, "app_feedback", "FB-", 3);
  db.prepare(
    `INSERT INTO app_feedback (
      id, user_id, user_name, user_role, category, message, page_path, photo_path, status, office_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW', NULL, ?)`,
  ).run(
    id,
    input.user_id,
    input.user_name,
    input.user_role,
    input.category,
    input.message,
    input.page_path ?? null,
    input.photo_path ?? null,
    nowIso(),
  );
  return mapFeedback(
    db.prepare("SELECT * FROM app_feedback WHERE id = ?").get(id) as Record<string, unknown>,
  );
}

export function updateFeedback(
  id: string,
  patch: { status?: FeedbackStatus; office_note?: string | null },
): AppFeedback | null {
  const current = getDb().prepare("SELECT * FROM app_feedback WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!current) return null;
  const status = patch.status ?? (current.status as FeedbackStatus);
  const office_note =
    patch.office_note === undefined ? ((current.office_note as string | null) ?? null) : patch.office_note;
  getDb()
    .prepare("UPDATE app_feedback SET status = ?, office_note = ? WHERE id = ?")
    .run(status, office_note, id);
  return mapFeedback(
    getDb().prepare("SELECT * FROM app_feedback WHERE id = ?").get(id) as Record<string, unknown>,
  );
}
