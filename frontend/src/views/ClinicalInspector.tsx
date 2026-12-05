import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Droplets, HeartPulse, MapPin, Wind } from "lucide-react";
import { tokens } from "../../tailwind.config";
import { NodeList } from "@/components/NodeList";
import { RiskVerdictCard } from "@/components/RiskVerdictCard";
import { VitalsChart } from "@/components/VitalsChart";
import { Card, CardHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { api } from "@/lib/api";
import { statusOf } from "@/lib/status";
import { fmt, timeAgo } from "@/lib/utils";
import { useLive } from "@/store/live";

function Metric({ icon: Icon, label, value, unit }: { icon: typeof Activity; label: string; value: string; unit: string }) {
  return (
    <div className="flex items-center gap-3">
      <Icon aria-hidden className="h-4 w-4 text-ink-muted" />
      <div>
        <p className="eyebrow">{label}</p>
        <p className="num text-lg font-semibold leading-tight">{value}<span className="ml-1 text-xs font-normal text-ink-muted">{unit}</span></p>
      </div>
    </div>
  );
}

export default function ClinicalInspector() {
  const nodesMap = useLive((s) => s.nodes);
  const hydrated = useLive((s) => s.hydrated);
  const selectedId = useLive((s) => s.selectedDeviceId);
  const select = useLive((s) => s.select);
  const nodes = useMemo(() => Object.values(nodesMap), [nodesMap]);

  useEffect(() => {
    if (!selectedId && nodes.length) {
      const worst = [...nodes].sort((a, b) => (b.status === "Critical" ? 2 : b.status === "Warning" ? 1 : 0) - (a.status === "Critical" ? 2 : a.status === "Warning" ? 1 : 0))[0];
      select(worst.device_id);
    }
  }, [selectedId, nodes, select]);

  const node = selectedId ? nodesMap[selectedId] : undefined;
  const history = useQuery({
    queryKey: ["history", selectedId],
    queryFn: () => api.history(selectedId!, 180),
    enabled: !!selectedId,
    refetchInterval: 2000,
  });
  const samples = history.data?.samples ?? [];

  return (
    <div className="grid grid-cols-12 gap-6">
      <Card className="col-span-12 h-[420px] overflow-hidden lg:col-span-4 lg:h-[calc(100vh-64px-48px-150px)] lg:min-h-[640px]">
        <NodeList nodes={nodes} loading={!hydrated} selectedId={selectedId} onSelect={(id) => select(id)} />
      </Card>

      <div className="col-span-12 space-y-6 lg:col-span-8">
        <Card className="p-5">
          {!node ? (
            hydrated ? <EmptyState title="Select a node" hint="Pick a sensor from the list to inspect its vitals." /> : <Skeleton className="h-16 w-full" />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="num text-xl font-semibold">{node.device_id}</h2>
                  <StatusBadge status={statusOf(node)} pulse />
                  {node.silent_hypoxia && <span className="rounded-full bg-critical-soft px-2.5 py-1 text-xs font-semibold text-critical-ink">Silent hypoxia flag</span>}
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-secondary">
                  <MapPin aria-hidden className="h-3.5 w-3.5" />{node.locality} · {node.zone_name}
                  {node.ts && <span className="text-ink-muted">· updated {timeAgo(node.ts)}</span>}
                </p>
              </div>
              <div className="flex flex-wrap gap-6">
                <Metric icon={HeartPulse} label="HR" value={fmt(node.heart_rate, 0)} unit="bpm" />
                <Metric icon={Droplets} label="SpO2" value={fmt(node.spo2, 1)} unit="%" />
                <Metric icon={Wind} label="AQI" value={fmt(node.local_aqi, 0)} unit="local" />
              </div>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {(["hr", "spo2"] as const).map((m) => (
            <Card key={m}>
              <CardHeader
                title={m === "hr" ? "Heart rate" : "SpO2"}
                subtitle="Raw vs 3-sample median filter · last 3 min"
              />
              <div className="p-3 pt-2">
                {history.isError ? <ErrorState detail={String(history.error)} onRetry={() => history.refetch()} />
                  : history.isLoading || !selectedId ? <Skeleton className="m-2 h-[220px]" />
                  : samples.length === 0 ? <EmptyState title="No readings yet" hint="Start the simulator to stream vitals." />
                  : <VitalsChart samples={samples} metric={m} color={m === "hr" ? tokens.accent.strong : tokens.normal.DEFAULT} />}
              </div>
            </Card>
          ))}
        </div>

        <RiskVerdictCard verdict={node?.verdict} />
      </div>
    </div>
  );
}
