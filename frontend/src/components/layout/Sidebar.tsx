import { Activity, PanelLeftClose, PanelLeftOpen, SlidersHorizontal } from "lucide-react";
import { motion } from "framer-motion";
import { useLive, useNav } from "@/store/live";
import { cn } from "@/lib/utils";
import { ConnectionChip } from "./ConnectionChip";
import { NAV } from "./nav";
import { SimulationControls } from "./SimulationControls";

interface Props {
  collapsed: boolean;
  /** Narrow viewport: expanded sidebar floats over the content. */
  overlay: boolean;
  onToggle: () => void;
}

export function Sidebar({ collapsed, overlay, onToggle }: Props) {
  const { view, setView } = useNav();
  const connection = useLive((s) => s.connection);
  const unread = useLive((s) => s.unread);

  return (
    <>
      {overlay && !collapsed && (
        <div aria-hidden className="fixed inset-0 z-[1090] bg-ink/20" onClick={onToggle} />
      )}
      <motion.aside
        aria-label="Primary"
        initial={false}
        animate={{ width: collapsed ? 72 : 240 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className={cn(
          "fixed inset-y-0 left-0 z-[1100] hidden flex-col border-r border-border bg-surface md:flex",
          overlay && !collapsed && "shadow-pop",
        )}
      >
        <div className={cn("flex h-topbar items-center gap-3 border-b border-border", collapsed ? "justify-center px-0" : "px-5")}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-strong text-white">
            <Activity aria-hidden className="h-5 w-5" />
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">Chennai Command</p>
              <p className="eyebrow truncate">Smart City · Health</p>
            </div>
          )}
        </div>

        <nav aria-label="Views" className={cn("flex flex-col gap-1 py-4", collapsed ? "px-3" : "px-3")}>
          {NAV.map((item) => {
            const active = view === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => { setView(item.view); if (overlay && !collapsed) onToggle(); }}
                aria-current={active ? "page" : undefined}
                aria-label={collapsed ? item.label : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "relative flex h-10 items-center gap-3 rounded-lg text-sm transition-colors",
                  collapsed ? "justify-center" : "px-3",
                  active ? "bg-accent-soft font-semibold text-accent-strong" : "text-ink-secondary hover:bg-bg hover:text-ink",
                )}
              >
                {active && <span aria-hidden className="absolute left-0 top-2 h-6 w-1 rounded-r bg-accent" />}
                <item.icon aria-hidden className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {item.view === "command" && unread > 0 && (
                  <span
                    className={cn(
                      "num rounded-full bg-critical-ink px-1.5 text-[10px] font-semibold leading-4 text-white",
                      collapsed ? "absolute right-1 top-1" : "ml-auto",
                    )}
                    aria-label={`${unread} unread alerts`}
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex-1 overflow-y-auto px-3">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggle}
              aria-label="Open simulation controls"
              title="Simulation controls"
              className="flex h-10 w-full items-center justify-center rounded-lg text-ink-secondary hover:bg-bg hover:text-ink"
            >
              <SlidersHorizontal aria-hidden className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <SimulationControls />
          )}
        </div>

        <div className={cn("flex items-center gap-2 border-t border-border p-3", collapsed ? "flex-col" : "justify-between")}>
          <ConnectionChip status={connection} compact={collapsed} />
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-bg hover:text-ink"
          >
            {collapsed ? <PanelLeftOpen aria-hidden className="h-4 w-4" /> : <PanelLeftClose aria-hidden className="h-4 w-4" />}
          </button>
        </div>
      </motion.aside>
    </>
  );
}
