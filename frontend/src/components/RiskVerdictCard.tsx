import { ArrowRight, Brain, ListChecks, Scale } from "lucide-react";
import type { Level, Verdict } from "@/lib/types";
import { STATUS_META } from "@/lib/status";
import { cn, fmt } from "@/lib/utils";
import { Card, CardHeader } from "./ui/card";
import { StatusBadge } from "./ui/status-badge";
import { EmptyState } from "./ui/states";

const LEVELS: Level[] = ["Normal", "Warning", "Critical"];

export function RiskVerdictCard({ verdict }: { verdict?: Verdict }) {
  return (
    <Card>
      <CardHeader title="Risk verdict" subtitle="Layer 1 rules and Layer 2 Random Forest; the most severe verdict wins" />
      {!verdict ? (
        <EmptyState title="No verdict yet" hint="Waiting for this node's first readings." />
      ) : (
        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-[1fr_1fr_auto_1fr] md:items-stretch">
          <section className="rounded-lg border border-border p-4" aria-label="Layer 1 clinical rules">
            <div className="mb-3 flex items-center gap-2 text-xs text-ink-secondary"><ListChecks aria-hidden className="h-4 w-4" />Layer 1 · rules</div>
            <StatusBadge status={verdict.layer1.level} />
            <ul className="mt-3 space-y-1 text-xs text-ink-secondary">
              {verdict.layer1.reasons.length ? verdict.layer1.reasons.map((r) => <li key={r}>• {r}</li>) : <li>All thresholds within range</li>}
            </ul>
            <p className="num mt-3 text-[11px] text-ink-muted">
              ΔSpO2 60 s: {fmt(verdict.spo2_drop_60s, 1)} · HR range: {fmt(verdict.hr_variation_60s, 1)}
            </p>
          </section>

          <section className="rounded-lg border border-border p-4" aria-label="Layer 2 Random Forest">
            <div className="mb-3 flex items-center gap-2 text-xs text-ink-secondary"><Brain aria-hidden className="h-4 w-4" />Layer 2 · Random Forest</div>
            <StatusBadge status={verdict.layer2.level} />
            {verdict.layer2.probabilities ? (
              <dl className="mt-3 space-y-1.5">
                {LEVELS.map((l) => {
                  const p = verdict.layer2.probabilities?.[l] ?? 0;
                  return (
                    <div key={l} className="grid grid-cols-[64px_1fr_40px] items-center gap-2 text-[11px]">
                      <dt className="text-ink-secondary">{l}</dt>
                      <dd className="h-1.5 overflow-hidden rounded-full bg-bg">
                        <div className="h-full rounded-full" style={{ width: `${p * 100}%`, background: STATUS_META[l].color }} />
                      </dd>
                      <dd className="num text-right text-ink">{(p * 100).toFixed(0)}%</dd>
                    </div>
                  );
                })}
              </dl>
            ) : <p className="mt-3 text-xs text-ink-muted">Model {verdict.layer2.note}</p>}
          </section>

          <div className="hidden items-center justify-center text-ink-muted md:flex"><ArrowRight aria-hidden className="h-5 w-5" /></div>

          <section
            className={cn("rounded-lg border p-4", verdict.final === "Critical" ? "border-critical/40 bg-critical-soft/50" : verdict.final === "Warning" ? "border-warning/40 bg-warning-soft/40" : "border-border")}
            aria-label="Final arbitration"
          >
            <div className="mb-3 flex items-center gap-2 text-xs text-ink-secondary"><Scale aria-hidden className="h-4 w-4" />Final · arbitration</div>
            <StatusBadge status={verdict.final} pulse />
            <p className="mt-3 text-xs text-ink-secondary">
              max({verdict.layer1.level}, {verdict.layer2.level}) = <span className="font-semibold text-ink">{verdict.final}</span>
            </p>
          </section>
        </div>
      )}
    </Card>
  );
}
