import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { statusOf, STATUS_META } from "@/lib/status";
import type { NodeState } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";
import { StatusDot } from "./ui/status-badge";
import { EmptyState, SkeletonRows } from "./ui/states";

const ZONE_ORDER = ["North Industrial Belt", "Central Core", "South IT Corridor", "Coastal & Senior Living Belt"];

interface Props {
  nodes: NodeState[];
  loading?: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function NodeList({ nodes, loading, selectedId, onSelect }: Props) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = nodes.filter((n) =>
      !needle || [n.device_id, n.locality, n.zone_name].some((s) => s.toLowerCase().includes(needle)));
    return ZONE_ORDER.map((z) => ({ zone: z, nodes: filtered.filter((n) => n.zone_name === z) }))
      .filter((g) => g.nodes.length);
  }, [nodes, q]);

  return (
    <div className="flex h-full flex-col">
      <div className="relative px-5 pt-5">
        <Search aria-hidden className="pointer-events-none absolute left-8 top-[30px] h-4 w-4 text-ink-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search node, locality or zone"
          aria-label="Search nodes"
          className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </div>
      <div className="mt-3 flex-1 overflow-y-auto px-3 pb-4">
        {loading ? <SkeletonRows rows={8} className="px-2" /> : groups.length === 0 ? (
          <EmptyState title="No matching nodes" hint="Try a device ID such as ESP32-N01 or a locality." />
        ) : groups.map((g) => (
          <section key={g.zone} aria-label={g.zone} className="mb-3">
            <h3 className="eyebrow sticky top-0 z-10 bg-surface px-2 py-2">{g.zone}</h3>
            <ul className="space-y-0.5">
              {g.nodes.map((n) => {
                const st = statusOf(n);
                const active = n.device_id === selectedId;
                return (
                  <li key={n.device_id}>
                    <button
                      type="button"
                      onClick={() => onSelect(n.device_id)}
                      aria-pressed={active}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors",
                        active ? "bg-accent-soft" : "hover:bg-bg",
                      )}
                    >
                      <StatusDot status={st} />
                      <span className="min-w-0 flex-1">
                        <span className="num block text-[13px] font-semibold">{n.device_id}</span>
                        <span className="block truncate text-xs text-ink-muted">{n.locality}</span>
                      </span>
                      <span className="num hidden text-right text-[11px] text-ink-secondary sm:block">
                        {fmt(n.spo2, 0)}% · {fmt(n.heart_rate, 0)}
                      </span>
                      <span className={cn("w-[58px] text-right text-[11px] font-semibold", STATUS_META[st].text)}>
                        {STATUS_META[st].label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
