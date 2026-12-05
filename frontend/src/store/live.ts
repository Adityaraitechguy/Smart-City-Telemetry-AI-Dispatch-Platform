import { create } from "zustand";
import type {
  Alert, Ambulance, Hospital, Kpis, LiveEvent, Mission, NodeState, RoutingMode, SimControl,
} from "@/lib/types";

export type ConnectionStatus = "connecting" | "live" | "reconnecting" | "offline";
export type View = "inspector" | "command" | "verification";

interface KpiSample { t: number; kpis: Kpis }

export interface LiveState {
  connection: ConnectionStatus;
  hydrated: boolean;
  lastUpdated: number | null;
  nodes: Record<string, NodeState>;
  alerts: Alert[];
  unread: number;
  kpis: Kpis | null;
  kpiHistory: KpiSample[];
  hospitals: Hospital[];
  ambulances: Ambulance[];
  missions: Mission[];
  events: LiveEvent[];
  routingMode: RoutingMode;
  control: SimControl | null;
  emailAvailable: boolean;
  selectedDeviceId: string | null;
  selectedAlertId: string | null;
  recentCriticalIds: string[];

  setConnection: (c: ConnectionStatus) => void;
  applySnapshot: (m: SnapshotMsg) => void;
  applyTick: (m: TickMsg) => void;
  addAlert: (a: Alert) => void;
  updateAlert: (a: Alert) => void;
  upsertMission: (m: Mission) => void;
  addEvent: (e: LiveEvent) => void;
  setControl: (c: SimControl) => void;
  select: (deviceId: string | null, alertId?: string | null) => void;
  markRead: () => void;
}

export interface SnapshotMsg {
  type: "snapshot"; ts: number; nodes: NodeState[]; alerts: Alert[]; kpis: Kpis;
  hospitals: Hospital[]; ambulances: Ambulance[]; missions: Mission[]; routing_mode: RoutingMode;
  events: LiveEvent[]; control: SimControl; email_available: boolean;
}
export interface TickMsg {
  type: "tick"; ts: number; nodes: NodeState[]; kpis: Kpis; hospitals: Hospital[];
  ambulances: Ambulance[]; missions: Mission[]; routing_mode: RoutingMode; events: LiveEvent[];
  control: SimControl;
}

const KPI_WINDOW_S = 60;

function pushKpi(hist: KpiSample[], t: number, kpis: Kpis): KpiSample[] {
  const next = [...hist, { t, kpis }];
  // keep ~2 minutes of history
  return next.filter((s) => s.t >= t - 2 * KPI_WINDOW_S);
}

/** KPI value about 60 s ago, for the ribbon's trend indicator. */
export function kpiBaseline(hist: KpiSample[], now: number): Kpis | null {
  if (!hist.length) return null;
  const target = now - KPI_WINDOW_S;
  let best = hist[0];
  for (const s of hist) if (s.t <= target) best = s;
  return best.kpis;
}

export const useLive = create<LiveState>((set) => ({
  connection: "connecting",
  hydrated: false,
  lastUpdated: null,
  nodes: {},
  alerts: [],
  unread: 0,
  kpis: null,
  kpiHistory: [],
  hospitals: [],
  ambulances: [],
  missions: [],
  events: [],
  routingMode: "osrm",
  control: null,
  emailAvailable: false,
  selectedDeviceId: null,
  selectedAlertId: null,
  recentCriticalIds: [],

  setConnection: (connection) => set({ connection }),

  applySnapshot: (m) =>
    set(() => ({
      hydrated: true,
      lastUpdated: m.ts,
      nodes: Object.fromEntries(m.nodes.map((n) => [n.device_id, n])),
      alerts: m.alerts,
      kpis: m.kpis,
      kpiHistory: [{ t: m.ts, kpis: m.kpis }],
      hospitals: m.hospitals,
      ambulances: m.ambulances,
      missions: m.missions,
      routingMode: m.routing_mode,
      events: m.events,
      control: { ...m.control, email_available: m.email_available },
      emailAvailable: m.email_available,
    })),

  applyTick: (m) =>
    set((s) => {
      const nodes = { ...s.nodes };
      for (const n of m.nodes) nodes[n.device_id] = { ...nodes[n.device_id], ...n };
      return {
        lastUpdated: m.ts,
        nodes,
        kpis: m.kpis,
        kpiHistory: pushKpi(s.kpiHistory, m.ts, m.kpis),
        hospitals: m.hospitals,
        ambulances: m.ambulances,
        missions: m.missions,
        routingMode: m.routing_mode,
        events: m.events,
        control: s.control ? { ...s.control, ...m.control } : m.control,
      };
    }),

  addAlert: (a) =>
    set((s) => ({
      alerts: [a, ...s.alerts.filter((x) => x.id !== a.id)].slice(0, 200),
      unread: s.unread + 1,
      recentCriticalIds:
        a.level === "Critical" ? [a.id, ...s.recentCriticalIds].slice(0, 5) : s.recentCriticalIds,
    })),

  updateAlert: (a) => set((s) => ({ alerts: s.alerts.map((x) => (x.id === a.id ? a : x)) })),

  upsertMission: (m) =>
    set((s) => {
      const exists = s.missions.some((x) => x.id === m.id);
      return { missions: exists ? s.missions.map((x) => (x.id === m.id ? m : x)) : [m, ...s.missions] };
    }),

  addEvent: (e) => set((s) => ({ events: [...s.events.filter((x) => x.id !== e.id), e] })),

  setControl: (control) => set((s) => ({ control: { ...s.control, ...control } })),

  select: (deviceId, alertId = null) => set({ selectedDeviceId: deviceId, selectedAlertId: alertId }),

  markRead: () => set({ unread: 0 }),
}));

/** Navigation lives in its own tiny store so view switches don't re-render live data consumers. */
interface NavState { view: View; setView: (v: View) => void }
const initialView = (): View => {
  const h = typeof window !== "undefined" ? window.location.hash.replace("#/", "") : "";
  return h === "inspector" || h === "verification" ? h : "command";
};
export const useNav = create<NavState>((set) => ({
  view: initialView(),
  setView: (view) => {
    if (typeof window !== "undefined") window.history.replaceState(null, "", `#/${view}`);
    set({ view });
  },
}));
