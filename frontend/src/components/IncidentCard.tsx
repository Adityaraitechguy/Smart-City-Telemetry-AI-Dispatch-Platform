import { Check, Clock, MapPin, Navigation, Siren } from "lucide-react";
import type { Alert, Hospital, Mission, NodeState } from "@/lib/types";
import { MISSION_STATES } from "@/lib/types";
import { statusOf } from "@/lib/status";
import { cn, fmt, formatTime } from "@/lib/utils";
import { FallbackRoutingChip } from "./layout/ConnectionChip";
import { StatusBadge } from "./ui/status-badge";
import { EmptyState } from "./ui/states";

interface Props {
  node?: NodeState;
  alert?: Alert;
  mission?: Mission;
  hospitals: Hospital[];
}

export function MissionStepper({ mission }: { mission: Mission }) {
  const idx = mission.state === "COMPLETED" ? MISSION_STATES.length : MISSION_STATES.indexOf(mission.state as (typeof MISSION_STATES)[number]);
  return (
    <ol aria-label="Ambulance status" className="space-y-0">
      {MISSION_STATES.map((s, i) => {
        const done = i < idx;
        const current = i === idx;
        const at = mission.history.find((h) => h.state === s)?.ts;
        return (
          <li key={s} className="relative flex gap-3 pb-4 last:pb-0" aria-current={current ? "step" : undefined}>
            {i < MISSION_STATES.length - 1 && (
              <span aria-hidden className={cn("absolute left-[11px] top-6 h-[calc(100%-20px)] w-0.5", done ? "bg-accent-strong" : "bg-border")} />
            )}
            <span
              className={cn(
                "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[10px]",
                done && "border-accent-strong bg-accent-strong text-white",
                current && "border-accent-strong bg-accent-soft text-accent-strong",
                !done && !current && "border-border bg-surface text-ink-muted",
              )}
            >
              {done ? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} /> : <span className="num font-semibold">{i + 1}</span>}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn("text-xs", current ? "font-semibold text-ink" : done ? "text-ink-secondary" : "text-ink-muted")}>
                {s}
                <span className="sr-only">{done ? " (completed)" : current ? " (current)" : " (pending)"}</span>
              </p>
              {current && (
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-bg">
                  <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${Math.round(mission.progress * 100)}%` }} />
                </div>
              )}
              {at && <p className="num text-[11px] text-ink-muted">{formatTime(at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function IncidentCard({ node, alert, mission, hospitals }: Props) {
  if (!node && !alert) {
    return <EmptyState icon={Siren} title="No incident selected" hint="Click a map node or an alert to open it here." />;
  }
  const deviceId = alert?.device_id ?? node!.device_id;
  const status = alert?.level ?? (node ? statusOf(node) : "Normal");
  const hospital = mission ? hospitals.find((h) => h.id === mission.hospital_id) : undefined;
  const diverted = mission?.diverted_from.map((id) => hospitals.find((h) => h.id === id)?.short ?? id) ?? [];
  const fallback = mission?.route_to_scene?.source === "haversine" || mission?.route_to_hospital?.source === "haversine";
  const eta = mission ? (mission.route_to_scene?.eta_min ?? 0) + (mission.route_to_hospital?.eta_min ?? 0) : null;

  return (
    <div className="space-y-4 p-5 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="num text-base font-semibold">{deviceId}</p>
          <p className="flex items-center gap-1 truncate text-xs text-ink-muted">
            <MapPin aria-hidden className="h-3 w-3" />{node?.locality ?? alert?.locality} · {node?.zone_name ?? alert?.zone_name}
          </p>
        </div>
        <StatusBadge status={status} pulse />
      </div>

      <dl className="num grid grid-cols-3 gap-2 rounded-lg bg-bg p-3 text-center">
        <div><dt className="eyebrow">SpO2</dt><dd className="text-sm font-semibold">{fmt(node?.spo2 ?? alert?.spo2, 1)}%</dd></div>
        <div><dt className="eyebrow">HR</dt><dd className="text-sm font-semibold">{fmt(node?.heart_rate ?? alert?.heart_rate, 0)}</dd></div>
        <div><dt className="eyebrow">AQI</dt><dd className="text-sm font-semibold">{fmt(node?.local_aqi ?? alert?.local_aqi, 0)}</dd></div>
      </dl>

      {alert && alert.reasons.length > 0 && (
        <ul className="space-y-1 text-xs text-ink-secondary">
          {alert.reasons.map((r) => <li key={r}>• {r}</li>)}
        </ul>
      )}

      {mission ? (
        <div className="space-y-3 rounded-lg border border-border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold">
              <Siren aria-hidden className="h-4 w-4 text-critical" />
              <span className="num">{mission.callsign}</span>
            </span>
            <span className="num text-xs text-ink-muted">{mission.id}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="eyebrow">Destination ICU</p>
              <p className="font-semibold">{hospital?.short ?? mission.hospital_id}</p>
              <p className="text-ink-muted">Bed reserved (pre-arrival)</p>
            </div>
            <div>
              <p className="eyebrow">Total ETA</p>
              <p className="num inline-flex items-center gap-1 font-semibold"><Clock aria-hidden className="h-3 w-3" />{fmt(eta, 0)} min</p>
              <p className="text-ink-muted">traffic-adjusted</p>
            </div>
          </div>
          {diverted.length > 0 && (
            <p className="inline-flex items-center gap-1.5 rounded-md bg-warning-soft px-2 py-1 text-[11px] font-semibold text-warning-ink">
              <Navigation aria-hidden className="h-3 w-3" /> Diverted: {diverted.join(", ")} had 0 ICU beds
            </p>
          )}
          {fallback && <div><FallbackRoutingChip /></div>}
          <MissionStepper mission={mission} />
        </div>
      ) : status === "Critical" ? (
        <p className="rounded-lg bg-bg p-3 text-xs text-ink-secondary">
          Dispatch is triggered once Critical persists for 5 consecutive readings, or is queued if no unit or bed is free.
        </p>
      ) : (
        <p className="rounded-lg bg-bg p-3 text-xs text-ink-muted">No ambulance dispatched for this node.</p>
      )}
    </div>
  );
}
