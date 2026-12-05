import { lazy, Suspense, useMemo } from "react";
import { Toaster } from "sonner";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AppShell } from "@/components/layout/AppShell";
import { KpiRibbon } from "@/components/KpiRibbon";
import { SkeletonRows } from "@/components/ui/states";
import { useLiveSocket } from "@/lib/useLiveSocket";
import { kpiBaseline, useLive, useNav } from "@/store/live";

const ClinicalInspector = lazy(() => import("@/views/ClinicalInspector"));
const CommandCenter = lazy(() => import("@/views/CommandCenter"));
const Verification = lazy(() => import("@/views/Verification"));

function LiveKpiRibbon() {
  const kpis = useLive((s) => s.kpis);
  const hist = useLive((s) => s.kpiHistory);
  const lastUpdated = useLive((s) => s.lastUpdated);
  const nodes = useLive((s) => s.nodes);
  const hospitals = useLive((s) => s.hospitals);
  const baseline = useMemo(() => (lastUpdated ? kpiBaseline(hist, lastUpdated) : null), [hist, lastUpdated]);
  const online = Object.values(nodes).filter((n) => !n.stale).length;
  const bedsFree = hospitals.reduce((a, h) => a + h.icu_available, 0);
  return <KpiRibbon kpis={kpis} baseline={baseline} nodesOnline={kpis ? online : undefined} bedsFree={hospitals.length ? bedsFree : undefined} />;
}

export default function App() {
  useLiveSocket();
  const view = useNav((s) => s.view);
  const reduce = useReducedMotion();

  return (
    <AppShell>
      <div className="space-y-6">
        <LiveKpiRibbon />
        <Suspense fallback={<SkeletonRows rows={6} />}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={view}
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              {view === "inspector" && <ClinicalInspector />}
              {view === "command" && <CommandCenter />}
              {view === "verification" && <Verification />}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </div>
      <Toaster position="top-right" richColors closeButton theme="light" toastOptions={{ className: "font-sans" }} />
    </AppShell>
  );
}
