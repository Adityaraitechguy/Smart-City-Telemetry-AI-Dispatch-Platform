import { AlertTriangle, CheckCircle2, OctagonAlert, WifiOff, type LucideIcon } from "lucide-react";
import { tokens } from "../../tailwind.config";
import type { Status } from "./types";

export interface StatusMeta {
  label: string;
  icon: LucideIcon;
  /** Solid hue for icons, dots, map markers and chart lines. */
  color: string;
  /** Tailwind classes for tinted badges/rows (text meets 4.5:1 on the tint). */
  badge: string;
  dot: string;
  text: string;
  rowTint: string;
}

export const STATUS_META: Record<Status, StatusMeta> = {
  Normal: {
    label: "Normal", icon: CheckCircle2, color: tokens.normal.DEFAULT,
    badge: "bg-normal-soft text-normal-ink", dot: "bg-normal", text: "text-normal-ink", rowTint: "",
  },
  Warning: {
    label: "Warning", icon: AlertTriangle, color: tokens.warning.DEFAULT,
    badge: "bg-warning-soft text-warning-ink", dot: "bg-warning", text: "text-warning-ink",
    rowTint: "bg-warning-soft/40",
  },
  Critical: {
    label: "Critical", icon: OctagonAlert, color: tokens.critical.DEFAULT,
    badge: "bg-critical-soft text-critical-ink", dot: "bg-critical", text: "text-critical-ink",
    rowTint: "bg-critical-soft/60",
  },
  Offline: {
    label: "Offline", icon: WifiOff, color: tokens.offline.DEFAULT,
    badge: "bg-offline-soft text-offline-ink", dot: "bg-offline", text: "text-offline-ink", rowTint: "",
  },
};

export const SEVERITY: Record<Status, number> = { Offline: -1, Normal: 0, Warning: 1, Critical: 2 };

export function statusOf(node: { status: Status; stale?: boolean }): Status {
  return node.stale ? "Offline" : node.status;
}
