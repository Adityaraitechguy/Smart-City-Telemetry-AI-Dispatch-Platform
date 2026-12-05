import { useState, type ReactNode } from "react";
import { BellOff, Truck } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { Alert, Level } from "@/lib/types";
import { STATUS_META } from "@/lib/status";
import { cn, timeAgo } from "@/lib/utils";
import { StatusBadge } from "./ui/status-badge";
import { EmptyState, SkeletonRows } from "./ui/states";

type Filter = "All" | Level;

/** With reduced motion, rows swap instantly instead of animating out. */
function MaybePresence({ animate, children }: { animate: boolean; children: ReactNode }) {
  return animate ? <AnimatePresence initial={false}>{children}</AnimatePresence> : <>{children}</>;
}
const FILTERS: Filter[] = ["All", "Critical", "Warning"];

interface Props {
  alerts: Alert[];
  selectedAlertId?: string | null;
  recentCriticalIds?: string[];
  loading?: boolean;
  onSelect: (a: Alert) => void;
  maxItems?: number;
}

export function AlertFeed({ alerts, selectedAlertId, recentCriticalIds = [], loading, onSelect, maxItems = 30 }: Props) {
  const [filter, setFilter] = useState<Filter>("All");
  const reduce = useReducedMotion();
  const shown = alerts.filter((a) => filter === "All" || a.level === filter).slice(0, maxItems);

  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label="Filter alerts by severity" className="mx-5 mt-4 inline-flex w-fit gap-1 rounded-lg bg-bg p-1">
        {FILTERS.map((f) => {
          const count = f === "All" ? alerts.length : alerts.filter((a) => a.level === f).length;
          return (
            <button
              key={f}
              role="tab"
              type="button"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={cn("rounded-md px-3 py-1 text-xs", filter === f ? "bg-surface font-semibold text-ink shadow-card" : "text-ink-secondary hover:text-ink")}
            >
              {f} <span className="num text-ink-muted">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex-1 overflow-y-auto px-3 pb-3" aria-live="polite" aria-relevant="additions">
        {loading ? <SkeletonRows rows={4} className="px-2" /> : shown.length === 0 ? (
          <EmptyState icon={BellOff} title="No alerts" hint="Alerts appear here when the risk engine raises a Warning or Critical verdict." />
        ) : (
          <ul className="space-y-1" data-testid="alert-feed">
            <MaybePresence animate={!reduce}>
              {shown.map((a) => {
                const meta = STATUS_META[a.level];
                const fresh = recentCriticalIds.includes(a.id);
                const selected = a.id === selectedAlertId;
                return (
                  <motion.li
                    key={a.id}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelect(a)}
                      aria-pressed={selected}
                      data-level={a.level}
                      data-highlighted={a.level === "Critical" || undefined}
                      className={cn(
                        "w-full rounded-lg border px-3 py-2.5 text-left transition-colors",
                        selected ? "border-accent bg-accent-soft/60" : "border-transparent hover:bg-bg",
                        !selected && meta.rowTint,
                        a.level === "Critical" && "border-l-4 border-l-critical",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <StatusBadge status={a.level} size="sm" pulse={fresh} />
                          <span className="num text-[13px] font-semibold">{a.device_id}</span>
                        </span>
                        <span className="text-[11px] text-ink-muted">{timeAgo(a.ts)}</span>
                      </div>
                      <p className="mt-1 truncate text-xs text-ink-secondary">{a.locality ?? a.zone_name} — {a.reasons[0] ?? "Risk engine verdict"}</p>
                      {a.mission_id && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-accent-strong">
                          <Truck aria-hidden className="h-3 w-3" /> {a.mission_id}
                        </p>
                      )}
                    </button>
                  </motion.li>
                );
              })}
            </MaybePresence>
          </ul>
        )}
      </div>
    </div>
  );
}
