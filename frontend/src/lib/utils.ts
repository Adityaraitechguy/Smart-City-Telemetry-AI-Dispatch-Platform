import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(epochSeconds: number | undefined | null): string {
  if (!epochSeconds) return "—";
  return new Date(epochSeconds * 1000).toLocaleTimeString("en-IN", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
}

export function timeAgo(epochSeconds: number, now = Date.now() / 1000): string {
  const s = Math.max(0, Math.round(now - epochSeconds));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

export function fmt(n: number | undefined | null, digits = 0): string {
  return n === undefined || n === null || Number.isNaN(n) ? "—" : n.toFixed(digits);
}

export function pct(n: number | undefined | null, digits = 1): string {
  return n === undefined || n === null ? "—" : `${(n * 100).toFixed(digits)}%`;
}
