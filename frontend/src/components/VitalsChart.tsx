import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "framer-motion";
import { tokens } from "../../tailwind.config";
import type { HistorySample } from "@/lib/types";
import { formatTime } from "@/lib/utils";

interface Props {
  samples: HistorySample[];
  metric: "hr" | "spo2";
  color: string;
}

const CFG = {
  hr: { raw: "hr_raw", filt: "hr_filtered", unit: "bpm", domain: [40, 170] as [number, number],
        refs: [{ y: 100, c: tokens.warning.DEFAULT, l: "100" }, { y: 130, c: tokens.critical.DEFAULT, l: "130" }] },
  spo2: { raw: "spo2_raw", filt: "spo2_filtered", unit: "%", domain: [80, 100] as [number, number],
          refs: [{ y: 94, c: tokens.warning.DEFAULT, l: "94" }, { y: 90, c: tokens.critical.DEFAULT, l: "90" }] },
} as const;

export function VitalsChart({ samples, metric, color }: Props) {
  const reduce = useReducedMotion();
  const c = CFG[metric];
  return (
    <div className="h-[240px] w-full" role="img" aria-label={`${metric === "hr" ? "Heart rate" : "SpO2"} raw versus median-filtered over the last 3 minutes`}>
      <ResponsiveContainer>
        <LineChart data={samples} margin={{ top: 8, right: 28, bottom: 0, left: -16 }}>
          <CartesianGrid stroke={tokens.border} vertical={false} />
          <XAxis dataKey="ts" tickFormatter={(t: number) => formatTime(t).slice(3)} minTickGap={40}
                 tick={{ fontSize: 11, fill: tokens.ink.muted, fontFamily: "JetBrains Mono" }} stroke={tokens.border} />
          <YAxis domain={c.domain} allowDataOverflow tick={{ fontSize: 11, fill: tokens.ink.muted, fontFamily: "JetBrains Mono" }}
                 stroke={tokens.border} width={48} />
          {c.refs.map((r) => (
            <ReferenceLine key={r.y} y={r.y} stroke={r.c} strokeDasharray="4 4" strokeOpacity={0.7}
                           label={{ value: r.l, position: "right", fontSize: 10, fill: r.c }} />
          ))}
          <Tooltip
            labelFormatter={(t: number) => formatTime(t)}
            formatter={(v: number, name: string) => [`${v.toFixed(1)} ${c.unit}`, name]}
            contentStyle={{ borderRadius: 10, border: `1px solid ${tokens.border}`, fontSize: 12, boxShadow: "0 8px 24px rgba(15,23,42,0.12)" }}
          />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: tokens.ink.secondary }} />
          <Line type="monotone" dataKey={c.raw} name="Raw" stroke="#94A3B8" strokeWidth={1} strokeDasharray="3 3" dot={false} isAnimationActive={!reduce} />
          <Line type="monotone" dataKey={c.filt} name="Filtered (median-3)" stroke={color} strokeWidth={2.25} dot={false} isAnimationActive={!reduce} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
