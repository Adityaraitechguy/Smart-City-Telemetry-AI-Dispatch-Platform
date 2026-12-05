import { useLive, useNav } from "@/store/live";
import { cn } from "@/lib/utils";
import { NAV } from "./nav";

export function BottomNav() {
  const { view, setView } = useNav();
  const unread = useLive((s) => s.unread);
  return (
    <nav
      aria-label="Views"
      className="fixed inset-x-0 bottom-0 z-[1100] grid h-16 grid-cols-3 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {NAV.map((item) => {
        const active = view === item.view;
        return (
          <button
            key={item.view}
            type="button"
            onClick={() => setView(item.view)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center justify-center gap-1 text-[11px]",
              active ? "font-semibold text-accent-strong" : "text-ink-secondary",
            )}
          >
            {active && <span aria-hidden className="absolute inset-x-8 top-0 h-0.5 rounded-b bg-accent" />}
            <item.icon aria-hidden className="h-5 w-5" />
            {item.short}
            {item.view === "command" && unread > 0 && (
              <span className="num absolute right-[28%] top-2 rounded-full bg-critical-ink px-1.5 text-[10px] leading-4 text-white">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
