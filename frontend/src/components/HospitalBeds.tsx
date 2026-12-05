import { BedDouble } from "lucide-react";
import type { Hospital } from "@/lib/types";
import { cn } from "@/lib/utils";
import { EmptyState, SkeletonRows } from "./ui/states";

export function HospitalBeds({ hospitals, loading }: { hospitals: Hospital[]; loading?: boolean }) {
  if (loading) return <SkeletonRows rows={5} className="p-5" />;
  if (!hospitals.length) return <EmptyState icon={BedDouble} title="No hospital data" />;
  const sorted = [...hospitals].sort((a, b) => b.icu_available - a.icu_available);
  return (
    <ul className="space-y-3 p-5 pt-4">
      {sorted.map((h) => {
        const used = h.icu_total - h.icu_available;
        const usedPct = (used / h.icu_total) * 100;
        const reservedPct = (h.icu_reserved / h.icu_total) * 100;
        const full = h.icu_available === 0;
        const low = !full && h.icu_available <= 1;
        return (
          <li key={h.id}>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-ink" title={h.name}>{h.short}</span>
              <span className={cn("num shrink-0", full ? "font-semibold text-critical-ink" : low ? "text-warning-ink" : "text-ink-secondary")}>
                {full ? "FULL · diverting" : `${h.icu_available} free`} <span className="text-ink-muted">/ {h.icu_total}</span>
              </span>
            </div>
            <div
              className="relative h-2 overflow-hidden rounded-full bg-bg"
              role="progressbar"
              aria-label={`${h.short} ICU occupancy`}
              aria-valuemin={0}
              aria-valuemax={h.icu_total}
              aria-valuenow={used}
              aria-valuetext={`${h.icu_available} of ${h.icu_total} ICU beds free, ${h.icu_reserved} reserved`}
            >
              <div className={cn("absolute inset-y-0 left-0 rounded-full", full ? "bg-critical" : low ? "bg-warning" : "bg-normal")} style={{ width: `${usedPct}%` }} />
              {h.icu_reserved > 0 && (
                <div
                  className="absolute inset-y-0 rounded-r-full bg-[repeating-linear-gradient(45deg,#0369A1_0_3px,#7DD3FC_3px_6px)]"
                  style={{ left: `${usedPct - reservedPct}%`, width: `${reservedPct}%` }}
                />
              )}
            </div>
            {h.icu_reserved > 0 && <p className="num mt-1 text-[11px] text-accent-strong">{h.icu_reserved} reserved for inbound</p>}
          </li>
        );
      })}
    </ul>
  );
}
