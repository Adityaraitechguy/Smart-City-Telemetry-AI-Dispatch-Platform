import { ArrowDownRight, ArrowUpRight, Building2, Cpu, Map as MapIcon, Minus, type LucideIcon } from "lucide-react";
import { STATUS_META } from "@/lib/status";
import type { Kpis, Status } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./AnimatedNumber";
import { Skeleton } from "./ui/states";

export interface KpiRibbonProps {
  kpis: Kpis | null;
  /** Values roughly 60 s ago, for trend arrows. */
  baseline?: Kpis | null;
  nodesOnline?: number;
  bedsFree?: number;
}

interface CardDef {
  key: keyof Kpis;
  label: string;
  icon: LucideIcon;
  status?: Status;
  note?: string;
  /** For status counts, "up" is bad news for Critical/Warning. */
  upIsBad?: boolean;
}

function Trend({ delta, upIsBad, note }: { delta: number | null; upIsBad?: boolean; note?: string }) {
  if (note !== undefined && delta === null) {
    return <span className="text-xs text-ink-muted">{note}</span>;
  }
  if (delta === null || delta === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
        <Minus aria-hidden className="h-3.5 w-3.5" /> No change · 60 s
      </span>
    );
  }
  const up = delta > 0;
  const bad = upIsBad ? up : !up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs", bad ? "text-critical-ink" : "text-normal-ink")}>
      <Icon aria-hidden className="h-3.5 w-3.5" />
      <span className="num">{up ? "+" : ""}{delta}</span> vs 60 s ago
    </span>
  );
}

export function KpiRibbon({ kpis, baseline, nodesOnline, bedsFree }: KpiRibbonProps) {
  const cards: CardDef[] = [
    { key: "nodes", label: "Sensor nodes", icon: Cpu, note: nodesOnline !== undefined ? `${nodesOnline} online` : undefined },
    { key: "zones", label: "GCC zones", icon: MapIcon, note: "Digital twin" },
    { key: "hospitals", label: "Hospitals", icon: Building2, note: bedsFree !== undefined ? `${bedsFree} ICU beds free` : undefined },
    { key: "critical", label: "Critical", icon: STATUS_META.Critical.icon, status: "Critical", upIsBad: true },
    { key: "warning", label: "Warning", icon: STATUS_META.Warning.icon, status: "Warning", upIsBad: true },
    { key: "normal", label: "Normal", icon: STATUS_META.Normal.icon, status: "Normal" },
  ];

  return (
    <section aria-label="Key indicators" className="grid grid-cols-12 gap-4 lg:gap-6">
      {cards.map((c) => {
        const Icon = c.icon;
        const meta = c.status ? STATUS_META[c.status] : null;
        const value = kpis?.[c.key];
        const isStatic = !c.status;
        const delta = kpis && baseline && !isStatic ? kpis[c.key] - baseline[c.key] : null;
        return (
          <article
            key={c.key}
            data-testid={`kpi-${c.key}`}
            className="card col-span-6 flex flex-col gap-3 p-4 md:col-span-4 lg:col-span-2"
          >
            <div className="flex items-center justify-between">
              <span className="eyebrow">{c.label}</span>
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-lg",
                  meta ? meta.badge : "bg-accent-soft text-accent-strong",
                )}
              >
                <Icon aria-hidden className="h-4 w-4" />
              </span>
            </div>
            {value === undefined ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <AnimatedNumber
                value={value}
                className={cn("num text-[28px] font-semibold leading-none", meta ? meta.text : "text-ink")}
              />
            )}
            <Trend delta={delta} upIsBad={c.upIsBad} note={isStatic ? (c.note ?? "Configured") : undefined} />
          </article>
        );
      })}
    </section>
  );
}
