import L from "leaflet";
import { tokens } from "../../../tailwind.config";
import type { Status } from "@/lib/types";

/** Shape encodes status as well as colour: circle = normal, triangle = warning, diamond = critical. */
export function statusShapeSvg(status: Status, size = 18): string {
  const c = { Normal: tokens.normal.DEFAULT, Warning: tokens.warning.DEFAULT, Critical: tokens.critical.DEFAULT, Offline: tokens.offline.DEFAULT }[status];
  const s = size;
  const stroke = `stroke="#fff" stroke-width="2"`;
  switch (status) {
    case "Warning":
      return `<svg width="${s}" height="${s}" viewBox="0 0 20 20"><path d="M10 2 L19 18 H1 Z" fill="${c}" ${stroke} stroke-linejoin="round"/><rect x="9.1" y="8" width="1.8" height="5" rx=".9" fill="#fff"/><circle cx="10" cy="15.2" r="1" fill="#fff"/></svg>`;
    case "Critical":
      return `<svg width="${s}" height="${s}" viewBox="0 0 20 20"><path d="M10 1 L19 10 L10 19 L1 10 Z" fill="${c}" ${stroke} stroke-linejoin="round"/><rect x="9.1" y="5.5" width="1.8" height="6" rx=".9" fill="#fff"/><circle cx="10" cy="14" r="1.1" fill="#fff"/></svg>`;
    case "Offline":
      return `<svg width="${s}" height="${s}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.5" fill="#fff" stroke="${c}" stroke-width="2.5" stroke-dasharray="3 2"/></svg>`;
    default:
      return `<svg width="${s}" height="${s}" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="${c}" ${stroke}/></svg>`;
  }
}

export function nodeIcon(status: Status, selected: boolean): L.DivIcon {
  const size = status === "Critical" ? 22 : 18;
  const ping = status === "Critical"
    ? `<span class="marker-ping" style="position:absolute;inset:0;border-radius:9999px;background:${tokens.critical.DEFAULT};opacity:.35"></span>` : "";
  const ring = selected
    ? `<span style="position:absolute;inset:-6px;border-radius:9999px;border:2px solid ${tokens.accent.strong}"></span>` : "";
  return L.divIcon({
    className: "marker-reset",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span style="position:relative;display:block;width:${size}px;height:${size}px">${ping}${ring}<span style="position:relative;display:block">${statusShapeSvg(status, size)}</span></span>`,
  });
}

export function ambulanceIcon(callsign: string, onMission: boolean): L.DivIcon {
  const bg = onMission ? tokens.accent.strong : "#fff";
  const fg = onMission ? "#fff" : tokens.accent.strong;
  return L.divIcon({
    className: "marker-reset",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<span title="${callsign}" style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;background:${bg};border:2px solid ${tokens.accent.strong};box-shadow:0 1px 3px rgba(15,23,42,.25)">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${fg}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 10H6"/><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.28a1 1 0 0 0-.684-.948l-1.923-.641a1 1 0 0 1-.578-.502l-1.539-3.076A1 1 0 0 0 16.382 8H14"/><path d="M8 8v4"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg></span>`,
  });
}

export function hospitalIcon(available: number): L.DivIcon {
  const full = available === 0;
  const color = full ? tokens.critical.ink : tokens.ink.DEFAULT;
  return L.divIcon({
    className: "marker-reset",
    iconSize: [44, 24],
    iconAnchor: [12, 12],
    html: `<span style="display:inline-flex;align-items:center;gap:3px;height:24px;padding:0 6px 0 3px;border-radius:7px;background:#fff;border:1.5px solid ${full ? tokens.critical.DEFAULT : tokens.border};box-shadow:0 1px 3px rgba(15,23,42,.18);font:600 11px 'JetBrains Mono',monospace;color:${color}">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:4px;background:${full ? tokens.critical.DEFAULT : tokens.accent.strong};color:#fff;font:700 11px 'DM Sans',sans-serif">H</span>${available}</span>`,
  });
}
