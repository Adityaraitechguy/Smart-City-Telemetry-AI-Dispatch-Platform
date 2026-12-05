import type { AuditPage, NodeHistory, SimControl, Verification, LiveEvent, Hospital } from "./types";

export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
export const WS_URL: string =
  import.meta.env.VITE_WS_URL ?? API_URL.replace(/^http/, "ws") + "/ws/live";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

export const api = {
  history: (id: string, seconds = 180) =>
    request<NodeHistory>(`/nodes/${encodeURIComponent(id)}/history?seconds=${seconds}`),
  hospitals: () => request<Hospital[]>("/hospitals"),
  verification: () => request<Verification>("/verification"),
  audit: (q: { status?: string; level?: string; device_id?: string; page: number; page_size: number }) => {
    const params = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => v !== undefined && v !== "" && params.set(k, String(v)));
    return request<AuditPage>(`/audit?${params}`);
  },
  control: () => request<SimControl>("/sim/control"),
  patchControl: (patch: Partial<SimControl>) =>
    request<SimControl>("/sim/control", { method: "PATCH", body: JSON.stringify(patch) }),
  inject: (preset = "ennore_smog_spike") =>
    request<LiveEvent>("/events/inject", { method: "POST", body: JSON.stringify({ preset }) }),
};
