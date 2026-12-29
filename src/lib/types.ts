export type MachineStatus = "In service" | "Stopped";
export type CheckResult = "Green" | "Orange" | "Red" | "NA";
export type OverallStatus = "Green" | "Orange" | "Red";
export type DefectRating = "Red" | "Orange";
export type DefectSeverity = "Safe to use" | "Stop work immediately";
export type DefectStatus = "Open" | "Resolved";
export type VehicleClass = "Plant" | "Van" | "Lorry";
export type MachineCategory =
  | "360° Excavator"
  | "Site Dumper"
  | "Telehandler"
  | "Ride-on Roller"
  | "Van"
  | "Lorry";

export const VEHICLE_CLASSES: VehicleClass[] = ["Plant", "Van", "Lorry"];

export const MACHINE_CATEGORIES: MachineCategory[] = [
  "360° Excavator",
  "Site Dumper",
  "Telehandler",
  "Ride-on Roller",
  "Van",
  "Lorry",
];

export const PLANT_CATEGORIES: MachineCategory[] = [
  "360° Excavator",
  "Site Dumper",
  "Telehandler",
  "Ride-on Roller",
];

export function vehicleClassForCategory(category: string): VehicleClass {
  if (category === "Van") return "Van";
  if (category === "Lorry") return "Lorry";
  return "Plant";
}

export function isRoadVehicle(vehicleClass: string | null | undefined): boolean {
  return vehicleClass === "Van" || vehicleClass === "Lorry";
}

export interface Machine {
  id: string;
  name: string;
  vehicle_class: VehicleClass;
  category: MachineCategory;
  make_model: string;
  serial_no: string;
  registration: string | null;
  current_hours: number;
  last_service_hours: number;
  next_service_hours: number;
  current_mileage: number | null;
  loler_due_date: string | null;
  puwer_due_date: string | null;
  mot_due_date: string | null;
  service_due_date: string | null;
  pmi_due_date: string | null;
  pmi_6wk_due_date: string | null;
  current_reading?: number | null;
  service_interval_units?: number | null;
  next_service_reading?: number | null;
  usage_unit?: "miles" | "hours" | null;
  service_prediction?: ServicePrediction | null;
  latest_check?: LatestCheckSummary | null;
  setup_status?: "unset" | "guessed" | "operator_confirmed" | "confirmed";
  setup_guess?: string | null;
  tax_due_date?: string | null;
  status: MachineStatus;
  created_at: string;
  updated_at: string;
}

export interface LatestCheckSummary {
  id: string;
  date_time: string;
  operator_name: string;
  overall_status: OverallStatus;
}

export type UsageUnit = "miles" | "hours";
export type ServiceMeterStatus = "OVERDUE" | "DUE SOON" | "OK";

export interface ServiceIntervalSuggestion {
  interval_units: number;
  interval_months: number;
  usage_unit: UsageUnit;
  label: string;
}

export interface ServicePrediction {
  current_reading: number;
  next_service_reading: number;
  service_interval_units: number;
  usage_unit: UsageUnit;
  units_remaining: number;
  usage_per_week: number | null;
  predicted_days_until_service: number | null;
  predicted_service_date: string | null;
  status: ServiceMeterStatus;
  pill: string;
}

export interface AssetReading {
  id: number;
  asset_id: string;
  reading: number;
  unit: UsageUnit;
  recorded_at: string;
  source: string;
  driver_id: string | null;
}

export const FEEDBACK_CATEGORIES = [
  "Bug / Problem",
  "Improvement Idea",
  "Something Missing",
  "General",
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export type FeedbackStatus = "NEW" | "REVIEWED" | "DONE";

export interface AppFeedback {
  id: string;
  user_id: string;
  user_name: string;
  user_role: AuthRole;
  category: FeedbackCategory | string;
  message: string;
  page_path: string | null;
  photo_path: string | null;
  status: FeedbackStatus;
  office_note: string | null;
  created_at: string;
}

export type FleetSection =
  | "all"
  | "excavators"
  | "rollers"
  | "dumpers"
  | "other_plant"
  | "lorries"
  | "vans";

export type CustomCheckScope = "category" | "machine";

export interface CustomCheckItem {
  id: number;
  scope_type: CustomCheckScope;
  scope_value: string;
  label: string;
  category_group: string;
  active: boolean;
  created_at: string;
  section?: string;
}

export type TicketStatus = "VALID" | "EXPIRING SOON" | "EXPIRED";

export const TICKET_TYPES = [
  "CPCS",
  "NPORS",
  "CSCS",
  "Driver CPC",
  "UK Driving Licence",
  "First Aid / Other",
] as const;

export type TicketType = (typeof TICKET_TYPES)[number];

export interface DriverTicket {
  id: string;
  driver_id: string;
  ticket_type: string;
  title: string;
  card_number: string | null;
  expiry_date: string | null;
  photo_path: string | null;
  created_at: string;
  status: TicketStatus;
}

export interface Driver {
  id: string;
  name: string;
  tickets_certs: string;
  primary_site: string;
  client_email: string | null;
  login_email: string | null;
  active: boolean;
  created_at: string;
  assigned_machine_ids: string[];
  session_version?: number;
}

export type AuthRole = "driver" | "office";

export interface AuthUser {
  role: AuthRole;
  id: string;
  email: string;
  name: string;
  driver_id?: string;
}

export interface CheckItemMaster {
  id: number;
  category: string;
  item_order: number;
  check_item: string;
  critical_stop_work: boolean;
  custom?: boolean;
  category_group?: string;
  section?: string;
  item_key?: string;
}

export interface CheckItemResult {
  id: number;
  check_id: string;
  master_item_id: number | null;
  item_order: number;
  check_item: string;
  result: CheckResult;
  orange_note: string | null;
  red_severity: DefectSeverity | null;
  red_description: string | null;
  photo_url: string | null;
}

export interface PrestartCheck {
  id: string;
  date_time: string;
  machine_id: string;
  driver_id: string | null;
  operator_name: string;
  engine_hours: number;
  overall_status: OverallStatus;
  defect_flagged: boolean;
  defect_severity: DefectSeverity | null;
  notes: string | null;
  machine_name?: string;
  machine_category?: string;
  machine_vehicle_class?: VehicleClass;
  machine_make_model?: string;
  machine_registration?: string | null;
  duration_seconds?: number | null;
  review_flags?: string[] | null;
  reviewed_at?: string | null;
}

export interface PrestartCheckDetail extends PrestartCheck {
  items: CheckItemResult[];
}

export interface Defect {
  id: string;
  check_id: string | null;
  check_item_result_id: number | null;
  item_order: number | null;
  check_item: string | null;
  reported_date: string;
  machine_id: string;
  reported_by: string;
  description: string;
  severity: DefectSeverity;
  status: DefectStatus;
  resolved_date: string | null;
  repair_cost_gbp: number | null;
  photo_url: string | null;
  rating: DefectRating;
  machine_name?: string;
  workflow_status?: "reported" | "fixed" | "signed_off";
  fitter_name?: string | null;
  fixed_at?: string | null;
  fixed_note?: string | null;
  fixed_photo_url?: string | null;
  signed_off_by?: string | null;
  signed_off_at?: string | null;
}

export interface JobCost {
  id: string;
  date: string;
  machine_id: string;
  job_site: string;
  hours_worked: number;
  fuel_cost_gbp: number;
  repair_parts_gbp: number;
  fitter_labour_gbp: number;
  total_cost_gbp: number;
  notes: string | null;
  machine_name?: string;
}

export interface MachineCostSummary {
  machine_id: string;
  machine_name: string;
  hours_worked: number;
  fuel_cost_gbp: number;
  repair_parts_gbp: number;
  fitter_labour_gbp: number;
  total_cost_gbp: number;
  cost_per_hour: number | null;
}

export type AlertKind = "LOLER" | "PUWER" | "SERVICE" | "MOT" | "PMI";
export type AlertBucket = "overdue" | "due_7" | "due_14" | "due_30";

export interface ComplianceAlert {
  machine_id: string;
  machine_name: string;
  kind: AlertKind;
  bucket: AlertBucket;
  due_label: string;
  detail: string;
}

export interface DashboardStats {
  fleet_count: number;
  in_service_count: number;
  stopped_count: number;
  compliance_pct: number;
  open_red_defects: number;
  orange_watchlist: number;
  loler_overdue: number;
  loler_due_soon: number;
  monthly_maintenance_spend: number;
  recent_checks: PrestartCheck[];
}

export interface CheckSubmitItem {
  master_item_id: number;
  item_order: number;
  check_item: string;
  result: CheckResult;
  orange_note?: string;
  red_severity?: DefectSeverity;
  red_description?: string;
  photo_url?: string;
  item_key?: string;
  answer_source?: string;
  reason_code?: string;
  cannot_photo?: boolean;
}

export interface CheckSubmitPayload {
  machine_id: string;
  driver_id?: string | null;
  operator_name: string;
  engine_hours: number;
  notes?: string;
  items: CheckSubmitItem[];
  idempotency_key?: string | null;
  schema_version?: number;
  machine_photo_url?: string | null;
  machine_photo_missing_reason?: string | null;
  spot_item_key?: string | null;
  started_at?: string | null;
  submitted_at?: string | null;
  duration_seconds?: number | null;
  defect_reviews?: Array<{ defect_id: string; outcome: "still_there" | "now_ok" | "worse" }>;
}

export const PLANS = [
  {
    id: "company-flat",
    name: "Company",
    price_gbp: 79,
    machine_limit: null,
    trial_days: 30,
    blurb: "£79 a month per company, flat. Unlimited machines, drivers and checks. 30-day free trial.",
  },
] as const;
