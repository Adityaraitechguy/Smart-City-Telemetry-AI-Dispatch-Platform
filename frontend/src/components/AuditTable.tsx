import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { api } from "@/lib/api";
import type { AuditRow } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { StatusBadge } from "./ui/status-badge";
import { EmptyState, ErrorState, SkeletonRows } from "./ui/states";

const STATUS_OPTS = [
  { v: "all", l: "All decisions" },
  { v: "Alert raised", l: "Alert raised" },
  { v: "Throttled (Suppressed)", l: "Throttled (Suppressed)" },
  { v: "No alert", l: "No alert" },
];
const LEVEL_OPTS = [{ v: "all", l: "Any level" }, { v: "Critical", l: "Critical" }, { v: "Warning", l: "Warning" }, { v: "Normal", l: "Normal" }];
const PAGE_SIZE = 20;

function AlertStatusPill({ s }: { s: AuditRow["alert_status"] }) {
  const cls = s === "Alert raised" ? "bg-critical-soft text-critical-ink"
    : s === "Throttled (Suppressed)" ? "bg-[#EDE9FE] text-[#5B21B6]" : "bg-bg text-ink-secondary";
  return <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold", cls)}>{s}</span>;
}

export function AuditTable() {
  const [status, setStatus] = useState("all");
  const [level, setLevel] = useState("all");
  const [device, setDevice] = useState("");
  const [page, setPage] = useState(1);

  const q = useQuery({
    queryKey: ["audit", status, level, device, page],
    queryFn: () => api.audit({
      status: status === "all" ? undefined : status, level: level === "all" ? undefined : level,
      device_id: device.trim().toUpperCase() || undefined, page, page_size: PAGE_SIZE,
    }),
    placeholderData: keepPreviousData,
    refetchInterval: page === 1 ? 5000 : false,
  });
  const totalPages = q.data ? Math.max(1, Math.ceil(q.data.total / PAGE_SIZE)) : 1;
  const counts = q.data?.status_counts ?? {};

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 px-5 pt-4">
        <div className="w-[220px]">
          <label id="audit-status" className="mb-1 block text-xs text-ink-secondary">Alert status</label>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
            <SelectTrigger aria-labelledby="audit-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_OPTS.map((o) => (
                <SelectItem key={o.v} value={o.v}>{o.l}{o.v !== "all" && counts[o.v] !== undefined ? ` (${counts[o.v]})` : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-[150px]">
          <label id="audit-level" className="mb-1 block text-xs text-ink-secondary">Final level</label>
          <Select value={level} onValueChange={(v) => { setLevel(v); setPage(1); }}>
            <SelectTrigger aria-labelledby="audit-level"><SelectValue /></SelectTrigger>
            <SelectContent>{LEVEL_OPTS.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="w-[170px]">
          <label htmlFor="audit-device" className="mb-1 block text-xs text-ink-secondary">Device ID</label>
          <input
            id="audit-device" value={device} placeholder="ESP32-N01"
            onChange={(e) => { setDevice(e.target.value); setPage(1); }}
            className="num h-10 w-full rounded-lg border border-border px-3 text-sm placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
        <p className="ml-auto pb-2 text-xs text-ink-muted">
          <span className="num text-ink">{q.data?.total.toLocaleString("en-IN") ?? "—"}</span> matching decisions
        </p>
      </div>

      <div className="mt-4 max-h-[520px] overflow-auto border-t border-border">
        {q.isError ? <ErrorState detail={String(q.error)} onRetry={() => q.refetch()} />
          : q.isLoading ? <SkeletonRows rows={8} className="p-5" />
          : !q.data?.items.length ? <EmptyState icon={ScrollText} title="No decisions match" hint="Change the filters, or start the simulator." />
          : (
            <table className="w-full min-w-[860px] text-left text-xs">
              <caption className="sr-only">Audit log of risk decisions</caption>
              <thead className="sticky top-0 z-10 bg-surface shadow-[0_1px_0_#E2E8F0]">
                <tr className="text-ink-muted">
                  {["Time", "Device", "Zone", "Layer 1", "Layer 2", "Final", "Alert status", "Reasons", "Mission"].map((h) => (
                    <th key={h} scope="col" className="eyebrow whitespace-nowrap px-4 py-3 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((r) => (
                  <tr key={r.id} className={cn("border-b border-border/70", r.alert_status === "Throttled (Suppressed)" && "bg-[#F5F3FF]/60")}>
                    <td className="num whitespace-nowrap px-4 py-2.5 text-ink-secondary">{formatTime(r.ts)}</td>
                    <td className="num whitespace-nowrap px-4 py-2.5 font-semibold">{r.device_id}</td>
                    <td className="max-w-[150px] truncate px-4 py-2.5 text-ink-secondary" title={r.zone_name}>{r.zone_name}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.layer1} size="sm" /></td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.layer2} size="sm" /></td>
                    <td className="px-4 py-2.5"><StatusBadge status={r.final} size="sm" /></td>
                    <td className="px-4 py-2.5"><AlertStatusPill s={r.alert_status} /></td>
                    <td className="max-w-[240px] truncate px-4 py-2.5 text-ink-secondary" title={r.reasons.join("; ")}>{r.reasons.join("; ") || "—"}</td>
                    <td className="num px-4 py-2.5 text-accent-strong">{r.mission_id ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>

      <div className="flex items-center justify-between border-t border-border px-5 py-3">
        <p className="text-xs text-ink-muted">Page <span className="num text-ink">{page}</span> of <span className="num">{totalPages.toLocaleString("en-IN")}</span></p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
            <ChevronLeft aria-hidden className="h-4 w-4" /> Prev
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
            Next <ChevronRight aria-hidden className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
