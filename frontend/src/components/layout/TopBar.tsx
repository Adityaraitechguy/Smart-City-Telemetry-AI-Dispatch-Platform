import { useEffect, useRef, useState } from "react";
import { Bell, Clock, SlidersHorizontal, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useLive, useNav } from "@/store/live";
import { formatTime, timeAgo } from "@/lib/utils";
import { StatusBadge } from "../ui/status-badge";
import { ConnectionChip, FallbackRoutingChip } from "./ConnectionChip";
import { NAV } from "./nav";
import { SimulationControls } from "./SimulationControls";

function NotificationBell() {
  const unread = useLive((s) => s.unread);
  const alerts = useLive((s) => s.alerts);
  const markRead = useLive((s) => s.markRead);
  const select = useLive((s) => s.select);
  const setView = useNav((s) => s.setView);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => { setOpen((o) => !o); markRead(); }}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ink-secondary hover:bg-bg hover:text-ink"
      >
        <Bell aria-hidden className="h-5 w-5" />
        {unread > 0 && (
          <span className="num absolute right-1 top-1 min-w-[18px] rounded-full bg-critical-ink px-1 text-center text-[10px] font-semibold leading-[18px] text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Recent alerts"
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-12 z-[1200] w-[320px] max-w-[calc(100vw-32px)] overflow-hidden rounded-xl border border-border bg-surface shadow-pop"
          >
            <div className="border-b border-border px-4 py-3 text-sm font-semibold">Recent alerts</div>
            <ul className="max-h-80 overflow-y-auto">
              {alerts.slice(0, 8).map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-bg"
                    onClick={() => { select(a.device_id, a.id); setView("command"); setOpen(false); }}
                  >
                    <StatusBadge status={a.level} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="num block text-xs font-semibold">{a.device_id}</span>
                      <span className="block truncate text-xs text-ink-muted">{a.reasons[0]}</span>
                    </span>
                    <span className="text-[11px] text-ink-muted">{timeAgo(a.ts)}</span>
                  </button>
                </li>
              ))}
              {alerts.length === 0 && <li className="px-4 py-6 text-center text-xs text-ink-muted">No alerts yet</li>}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MobileControls() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Simulation controls"
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-secondary hover:bg-bg md:hidden"
      >
        <SlidersHorizontal aria-hidden className="h-5 w-5" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[1300] md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
            <motion.div
              role="dialog" aria-label="Simulation controls"
              initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }}
              className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-surface p-4 pb-8 shadow-pop"
            >
              <div className="mb-2 flex justify-end">
                <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-bg">
                  <X aria-hidden className="h-5 w-5" />
                </button>
              </div>
              <SimulationControls />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function TopBar() {
  const view = useNav((s) => s.view);
  const connection = useLive((s) => s.connection);
  const lastUpdated = useLive((s) => s.lastUpdated);
  const routingMode = useLive((s) => s.routingMode);
  const item = NAV.find((n) => n.view === view)!;

  return (
    <header className="sticky top-0 z-[1000] flex h-topbar items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur md:px-6">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold md:text-lg">{item.label}</h1>
        <p className="hidden truncate text-xs text-ink-muted sm:block">{item.subtitle}</p>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1.5 text-xs text-ink-muted lg:inline-flex" aria-live="off">
          <Clock aria-hidden className="h-3.5 w-3.5" />
          Last updated <span className="num text-ink">{formatTime(lastUpdated)}</span>
        </span>
        {routingMode === "fallback" && <span className="hidden sm:inline-flex"><FallbackRoutingChip /></span>}
        <ConnectionChip status={connection} compact={false} />
        <MobileControls />
        <NotificationBell />
      </div>
    </header>
  );
}
