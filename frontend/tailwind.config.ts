import type { Config } from "tailwindcss";

/**
 * Design tokens: every colour in the app comes from here.
 * Status hues (normal/warning/critical/aqi DEFAULT) are used for fills, icons, map
 * markers and chart lines. Text uses the `ink` variants, which meet 4.5:1 on white
 * and on their soft tints (#D97706, #059669, #EA580C and #0284C7 are below 4.5:1 for text).
 */
export const tokens = {
  bg: "#F8FAFC",
  surface: "#FFFFFF",
  border: "#E2E8F0",
  ink: { DEFAULT: "#0F172A", secondary: "#475569", muted: "#64748B" },
  accent: { DEFAULT: "#0284C7", strong: "#0369A1", soft: "#E0F2FE" },
  normal: { DEFAULT: "#059669", ink: "#047857", soft: "#D1FAE5" },
  warning: { DEFAULT: "#D97706", ink: "#B45309", soft: "#FEF3C7" },
  critical: { DEFAULT: "#DC2626", ink: "#B91C1C", soft: "#FEE2E2" },
  aqi: { DEFAULT: "#EA580C", ink: "#C2410C", soft: "#FFEDD5" },
  offline: { DEFAULT: "#94A3B8", ink: "#475569", soft: "#F1F5F9" },
} as const;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    screens: { sm: "640px", md: "768px", lg: "1100px", xl: "1280px", "2xl": "1440px" },
    extend: {
      colors: {
        bg: tokens.bg,
        surface: tokens.surface,
        border: tokens.border,
        ink: tokens.ink,
        accent: tokens.accent,
        normal: tokens.normal,
        warning: tokens.warning,
        critical: tokens.critical,
        aqi: tokens.aqi,
        offline: tokens.offline,
      },
      fontFamily: {
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      borderRadius: { card: "14px", lg: "12px", xl: "16px" },
      boxShadow: { card: "0 1px 3px rgba(15,23,42,0.08)", pop: "0 8px 24px rgba(15,23,42,0.12)" },
      spacing: { sidebar: "240px", rail: "72px", topbar: "64px" },
      maxWidth: { content: "1440px" },
      keyframes: {
        "soft-pulse": {
          "0%,100%": { boxShadow: "0 0 0 0 rgba(220,38,38,0.35)" },
          "50%": { boxShadow: "0 0 0 6px rgba(220,38,38,0)" },
        },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        "soft-pulse": "soft-pulse 1.8s ease-in-out infinite",
        shimmer: "shimmer 1.4s infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
