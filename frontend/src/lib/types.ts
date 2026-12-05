export type Status = "Normal" | "Warning" | "Critical" | "Offline";
export type Level = Exclude<Status, "Offline">;
export type Scenario = "normal" | "tachycardia" | "silent_hypoxia" | "motion_artifact";
export type ScenarioMode = "auto" | Scenario;

export interface Verdict {
  layer1: { level: Level; reasons: string[] };
  layer2: { level: Level; probabilities: Record<string, number> | null; note: string };
  final: Level;
  spo2_drop_60s: number;
  hr_variation_60s: number;
}

export interface NodeState {
  device_id: string;
  zone_name: string;
  locality: string;
  lat: number;
  lon: number;
  status: Status;
  stale: boolean;
  ts?: number;
  heart_rate?: number;
  spo2?: number;
  heart_rate_raw?: number;
  spo2_raw?: number;
  local_aqi?: number;
  scenario?: Scenario | null;
  silent_hypoxia?: boolean;
  verdict?: Verdict;
}

export interface Alert {
  id: string;
  ts: number;
  sensor_ts: number;
  device_id: string;
  zone_name: string;
  locality: string | null;
  level: Level;
  reasons: string[];
  silent_hypoxia: boolean;
  heart_rate: number;
  spo2: number;
  local_aqi: number;
  lat: number;
  lon: number;
  mission_id: string | null;
}

export interface Hospital {
  id: string;
  name: string;
  short: string;
  lat: number;
  lon: number;
  icu_total: number;
  icu_available: number;
  icu_reserved: number;
  icu_occupied: number;
}

export interface Ambulance {
  callsign: string;
  base: string;
  lat: number;
  lon: number;
  status: "AVAILABLE" | "ON MISSION";
  mission_id: string | null;
}

export interface RouteLeg {
  distance_km: number;
  eta_min: number;
  source: "osrm" | "haversine";
  geometry: [number, number][];
}

export const MISSION_STATES = [
  "DISPATCHED",
  "EN ROUTE (GREEN CORRIDOR)",
  "ON SCENE",
  "TRANSPORTING TO ICU",
] as const;
export type MissionState = (typeof MISSION_STATES)[number] | "COMPLETED";

export interface Mission {
  id: string;
  device_id: string;
  zone_name: string;
  patient: { lat: number; lon: number };
  callsign: string;
  hospital_id: string;
  diverted_from: string[];
  state: MissionState;
  progress: number;
  history: { state: MissionState; ts: number }[];
  created_ts: number;
  route_to_scene: RouteLeg | null;
  route_to_hospital: RouteLeg | null;
}

export interface Kpis {
  nodes: number;
  zones: number;
  hospitals: number;
  critical: number;
  warning: number;
  normal: number;
}

export interface SimControl {
  scenario_mode: ScenarioMode;
  speed: number;
  throttle_enabled: boolean;
  email_enabled: boolean;
  email_available?: boolean;
}

export interface LiveEvent {
  id: string;
  preset: string;
  label: string;
  lat: number;
  lon: number;
  radius_km: number;
  aqi_boost: number;
  started_at: number;
  expires_at: number;
}

export interface HistorySample {
  ts: number;
  hr_raw: number;
  spo2_raw: number;
  hr_filtered: number;
  spo2_filtered: number;
  status?: Level;
}

export interface NodeHistory {
  device_id: string;
  node: NodeState;
  samples: HistorySample[];
}

export interface AuditRow {
  id: number;
  ts: number;
  device_id: string;
  zone_name: string;
  layer1: Level;
  layer2: Level;
  final: Level;
  silent_hypoxia: boolean;
  reasons: string[];
  alert_status: "Alert raised" | "Throttled (Suppressed)" | "No alert";
  mission_id: string | null;
}

export interface AuditPage {
  items: AuditRow[];
  total: number;
  page: number;
  page_size: number;
  status_counts: Record<string, number>;
}

export interface ModelEvaluation {
  model_version: string;
  evaluated_on: string;
  n_train_sessions: number;
  n_test_sessions: number;
  n_train_windows: number;
  n_test_windows: number;
  session_leakage: number;
  critical_recall: number;
  warning_recall: number;
  normal_recall: number;
  confusion_matrix: number[][];
  labels: string[];
}

export interface Verification {
  tests: {
    generated_at: number;
    passed: number;
    total: number;
    categories: { name: string; passed: number; total: number }[];
  } | null;
  model: ModelEvaluation;
  disclaimer: string;
}

export type RoutingMode = "osrm" | "fallback";
