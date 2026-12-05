import { useEffect, useState, type ReactNode } from "react";
import { useIsMobile, useIsWide } from "@/lib/useMediaQuery";
import { cn } from "@/lib/utils";
import { BottomNav } from "./BottomNav";
import { Footer } from "./Footer";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

export function AppShell({ children }: { children: ReactNode }) {
  const isWide = useIsWide();
  const isMobile = useIsMobile();
  const [userCollapsed, setUserCollapsed] = useState(false);
  const [narrowExpanded, setNarrowExpanded] = useState(false);

  useEffect(() => { if (isWide) setNarrowExpanded(false); }, [isWide]);

  // >=1100: user-controlled. 768-1099: icon rail; expanding floats over content.
  const collapsed = isWide ? userCollapsed : !narrowExpanded;
  const railWidth = isWide ? (userCollapsed ? 72 : 240) : 72;
  const toggle = () => (isWide ? setUserCollapsed((c) => !c) : setNarrowExpanded((e) => !e));

  return (
    <div className="min-h-screen bg-bg">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[2000] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      {!isMobile && <Sidebar collapsed={collapsed} overlay={!isWide} onToggle={toggle} />}
      <div
        className={cn("flex min-h-screen flex-col transition-[padding] duration-200", isMobile && "pb-16")}
        style={{ paddingLeft: isMobile ? 0 : railWidth }}
      >
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-content flex-1 p-4 md:p-6">
          {children}
          <Footer />
        </main>
      </div>
      {isMobile && <BottomNav />}
    </div>
  );
}
