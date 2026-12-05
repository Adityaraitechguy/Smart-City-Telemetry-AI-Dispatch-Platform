import { Radio, RefreshCw, Route, WifiOff } from "lucide-react";
import type { ConnectionStatus } from "@/store/live";
import { cn } from "@/lib/utils";

const META: Record<ConnectionStatus, { label: string; cls: string; Icon: typeof Radio; spin?: boolean }> = {
  live: { label: "Live", cls: "bg-normal-soft text-normal-ink", Icon: Radio },
  connecting: { label: "Connecting…", cls: "bg-accent-soft text-accent-strong", Icon: RefreshCw, spin: true },
  reconnecting: { label: "Reconnecting…", cls: "bg-warning-soft text-warning-ink", Icon: RefreshCw, spin: true },
  offline: { label: "Offline", cls: "bg-critical-soft text-critical-ink", Icon: WifiOff },
};

export function ConnectionChip({ status, compact = false }: { status: ConnectionStatus; compact?: boolean }) {
  const m = META[status];
  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={`WebSocket ${m.label}`}
      title={`WebSocket: ${m.label}`}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold", m.cls)}
    >
      <m.Icon aria-hidden className={cn("h-3.5 w-3.5", m.spin && "animate-spin")} />
      {!compact && m.label}
    </span>
  );
}

export function FallbackRoutingChip() {
  return (
    <span
      role="status"
      title="OSRM routing is unreachable; ETAs use Haversine distance with a traffic factor"
      className="inline-flex items-center gap-1.5 rounded-full bg-aqi-soft px-2.5 py-1 text-xs font-semibold text-aqi-ink"
    >
      <Route aria-hidden className="h-3.5 w-3.5" /> Fallback routing
    </span>
  );
}
