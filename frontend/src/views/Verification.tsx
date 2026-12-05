import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, FlaskConical, Info, ShieldCheck, Target, XCircle, type LucideIcon } from "lucide-react";
import { AuditTable } from "@/components/AuditTable";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatTime, pct } from "@/lib/utils";

function StatCard({ icon: Icon, label, value, note, good, loading }: {
  icon: LucideIcon; label: string; value: string; note: string; good?: boolean; loading?: boolean;
}) {
  return (
    <Card className="col-span-12 flex items-start gap-4 p-5 md:col-span-4">
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", good === false ? "bg-critical-soft text-critical-ink" : "bg-normal-soft text-normal-ink")}>
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="eyebrow">{label}</p>
        {loading ? <Skeleton className="mt-1 h-8 w-24" /> : <p className="num text-[28px] font-semibold leading-tight">{value}</p>}
        <p className="mt-1 text-xs text-ink-muted">{note}</p>
      </div>
    </Card>
  );
}

export default function Verification() {
  const q = useQuery({ queryKey: ["verification"], queryFn: api.verification, refetchInterval: 30_000 });
  const t = q.data?.tests;
  const m = q.data?.model;

  return (
    <div className="space-y-6">
      {q.isError ? (
        <Card><ErrorState title="Couldn't load verification results" detail={String(q.error)} onRetry={() => q.refetch()} /></Card>
      ) : (
        <div className="grid grid-cols-12 gap-6">
          <StatCard
            icon={FlaskConical} label="Backend tests" loading={q.isLoading}
            value={t ? `${t.passed}/${t.total}` : "Not run"}
            good={t ? t.passed === t.total : undefined}
            note={t ? `pytest · last run ${formatTime(t.generated_at)}` : "Run `pytest` in /backend to publish results"}
          />
          <StatCard
            icon={Target} label="Critical recall (Layer 2)" loading={q.isLoading}
            value={pct(m?.critical_recall)}
            good={m ? m.critical_recall >= 0.95 : undefined}
            note={m ? `${m.n_test_windows} windows · ${m.n_test_sessions} held-out simulated sessions` : ""}
          />
          <StatCard
            icon={ShieldCheck} label="Session leakage" loading={q.isLoading}
            value={m ? String(m.session_leakage) : "—"}
            good={m ? m.session_leakage === 0 : undefined}
            note={m ? `${m.n_train_sessions} train / ${m.n_test_sessions} test sessions, split by session` : ""}
          />
        </div>
      )}

      <p className="flex items-start gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-xs text-ink-secondary">
        <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-strong" />
        {q.data?.disclaimer ?? "Metrics are measured on simulated sessions only and are not evidence of clinical accuracy."}
      </p>

      <div className="grid grid-cols-12 gap-6">
        <Card className="col-span-12 lg:col-span-7">
          <CardHeader title="Test categories" subtitle="From the latest pytest run" />
          {q.isLoading ? <SkeletonRows rows={7} className="p-5" /> : !t ? (
            <EmptyState icon={FlaskConical} title="No test report yet" hint="Run pytest in /backend; results are written to reports/test_report.json." />
          ) : (
            <table className="mt-3 w-full text-left text-sm">
              <caption className="sr-only">Test results by category</caption>
              <thead><tr className="border-b border-border">
                <th scope="col" className="eyebrow px-5 py-2 font-normal">Category</th>
                <th scope="col" className="eyebrow px-5 py-2 text-right font-normal">Cases</th>
                <th scope="col" className="eyebrow px-5 py-2 text-right font-normal">Result</th>
              </tr></thead>
              <tbody>
                {t.categories.map((c) => {
                  const ok = c.passed === c.total;
                  return (
                    <tr key={c.name} className="border-b border-border/70 last:border-0">
                      <td className="px-5 py-3">{c.name}</td>
                      <td className="num px-5 py-3 text-right text-ink-secondary">{c.passed}/{c.total}</td>
                      <td className="px-5 py-3 text-right">
                        <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", ok ? "bg-normal-soft text-normal-ink" : "bg-critical-soft text-critical-ink")}>
                          {ok ? <CheckCircle2 aria-hidden className="h-3 w-3" /> : <XCircle aria-hidden className="h-3 w-3" />}{ok ? "Pass" : "Fail"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="col-span-12 lg:col-span-5">
          <CardHeader title="Layer 2 confusion matrix" subtitle={m ? `${m.model_version} · rows = truth, columns = predicted` : undefined} />
          {!m ? <SkeletonRows rows={4} className="p-5" /> : (
            <div className="p-5">
              <table className="num w-full text-center text-xs">
                <caption className="sr-only">Confusion matrix on held-out simulated windows</caption>
                <thead><tr><th scope="col" />{m.labels.map((l) => <th key={l} scope="col" className="eyebrow py-2 font-normal">{l}</th>)}</tr></thead>
                <tbody>
                  {m.confusion_matrix.map((row, i) => (
                    <tr key={m.labels[i]}>
                      <th scope="row" className="eyebrow py-2 pr-2 text-left font-normal">{m.labels[i]}</th>
                      {row.map((v, j) => (
                        <td key={j} className={cn("rounded-md py-3", i === j ? "bg-normal-soft font-semibold text-normal-ink" : v ? "bg-critical-soft text-critical-ink" : "text-ink-muted")}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                {([["Normal", m.normal_recall], ["Warning", m.warning_recall], ["Critical", m.critical_recall]] as const).map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-bg p-2"><dt className="text-ink-muted">{l} recall</dt><dd className="num font-semibold">{pct(v)}</dd></div>
                ))}
              </dl>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Audit log" subtitle="Every decision is written to SQLite, including throttled (suppressed) alerts" />
        <AuditTable />
      </Card>
    </div>
  );
}
