import { useMemo } from "react";
import { CityMap } from "@/components/map/CityMap";
import { AlertFeed } from "@/components/AlertFeed";
import { HospitalBeds } from "@/components/HospitalBeds";
import { IncidentCard } from "@/components/IncidentCard";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/states";
import { useLive } from "@/store/live";

export default function CommandCenter() {
  const s = useLive();
  const nodes = useMemo(() => Object.values(s.nodes), [s.nodes]);
  const node = s.selectedDeviceId ? s.nodes[s.selectedDeviceId] : undefined;
  const alert = s.selectedAlertId
    ? s.alerts.find((a) => a.id === s.selectedAlertId)
    : s.selectedDeviceId ? s.alerts.find((a) => a.device_id === s.selectedDeviceId) : undefined;
  const mission = useMemo(() => {
    if (!s.selectedDeviceId) return undefined;
    const forDevice = s.missions.filter((m) => m.device_id === s.selectedDeviceId);
    return forDevice.find((m) => m.state !== "COMPLETED") ?? (alert?.mission_id ? forDevice.find((m) => m.id === alert.mission_id) : undefined);
  }, [s.missions, s.selectedDeviceId, alert?.mission_id]);
  const activeMissions = s.missions.filter((m) => m.state !== "COMPLETED").length;

  return (
    <div className="grid grid-cols-12 gap-6">
      <Card className="col-span-12 -mx-4 overflow-hidden rounded-none border-x-0 md:mx-0 md:rounded-card md:border-x lg:sticky lg:top-[88px] lg:col-span-8 lg:self-start">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div>
            <h2 className="card-title">City risk map</h2>
            <p className="text-xs text-ink-muted">Greater Chennai digital twin · hover a node for vitals, click to open</p>
          </div>
          <span className="num rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent-strong">
            {activeMissions} active {activeMissions === 1 ? "mission" : "missions"}
          </span>
        </div>
        <div className="-mx-0 h-[70vh] min-h-[420px] md:h-[640px]">
          {s.hydrated ? (
            <CityMap
              nodes={nodes} hospitals={s.hospitals} ambulances={s.ambulances} missions={s.missions}
              events={s.events} selectedId={s.selectedDeviceId}
              onSelectNode={(id) => s.select(id)}
            />
          ) : <Skeleton className="h-full w-full rounded-none" />}
        </div>
      </Card>

      <div className="col-span-12 grid grid-cols-1 gap-6 md:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
        <Card className="flex h-[360px] flex-col md:col-span-2 lg:col-span-1">
          <CardHeader title="Live alert feed" subtitle="Newest first · one alert per device per 120 s" />
          <div className="min-h-0 flex-1">
            <AlertFeed
              alerts={s.alerts} loading={!s.hydrated} selectedAlertId={s.selectedAlertId}
              recentCriticalIds={s.recentCriticalIds}
              onSelect={(a) => s.select(a.device_id, a.id)}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Selected incident" subtitle="Synced with the Clinical Inspector" />
          <IncidentCard node={node} alert={alert} mission={mission} hospitals={s.hospitals} />
        </Card>
        <Card>
          <CardHeader title="Hospital ICU beds" subtitle="Simulated capacity · striped = reserved by pre-arrival alert" />
          <HospitalBeds hospitals={s.hospitals} loading={!s.hydrated} />
        </Card>
      </div>
    </div>
  );
}
