import { Radar, ShieldCheck, Stethoscope, type LucideIcon } from "lucide-react";
import type { View } from "@/store/live";

export const NAV: { view: View; label: string; short: string; icon: LucideIcon; subtitle: string }[] = [
  { view: "inspector", label: "Clinical Inspector", short: "Inspector", icon: Stethoscope, subtitle: "Per-node vitals and dual-layer risk verdicts" },
  { view: "command", label: "Command Center", short: "Command", icon: Radar, subtitle: "City risk map, live alerts and 108 dispatch" },
  { view: "verification", label: "Verification", short: "Verify", icon: ShieldCheck, subtitle: "Test results, model metrics and audit trail" },
];
