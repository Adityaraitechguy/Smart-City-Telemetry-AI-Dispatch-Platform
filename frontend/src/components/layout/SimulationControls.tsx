import { useEffect, useRef, useState } from "react";
import { Factory, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { ScenarioMode, SimControl } from "@/lib/types";
import { useLive } from "@/store/live";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Slider } from "../ui/slider";
import { Switch } from "../ui/switch";

const SCENARIOS: { value: ScenarioMode; label: string }[] = [
  { value: "auto", label: "Zone profiles (auto)" },
  { value: "normal", label: "All normal" },
  { value: "tachycardia", label: "Tachycardia" },
  { value: "silent_hypoxia", label: "Silent hypoxia" },
  { value: "motion_artifact", label: "Motion artifact" },
];

export function SimulationControls() {
  const control = useLive((s) => s.control);
  const emailAvailable = useLive((s) => s.emailAvailable);
  const smogActive = useLive((s) => s.events.some((e) => e.preset === "ennore_smog_spike"));
  const setControl = useLive((s) => s.setControl);
  const [speed, setSpeed] = useState<number>(control?.speed ?? 1);
  const [injecting, setInjecting] = useState(false);
  const speedTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => { if (control) setSpeed(control.speed); }, [control?.speed]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = async (p: Partial<SimControl>) => {
    if (control) setControl({ ...control, ...p });
    try {
      setControl(await api.patchControl(p));
    } catch (e) {
      toast.error("Couldn't update simulation", { description: String(e) });
    }
  };

  const inject = async () => {
    setInjecting(true);
    try {
      const ev = await api.inject("ennore_smog_spike");
      toast.warning(`${ev.label} injected`, { description: `Nodes within ${ev.radius_km} km will desaturate (simulated)` });
    } catch (e) {
      toast.error("Injection failed", { description: String(e) });
    } finally {
      setInjecting(false);
    }
  };

  const disabled = !control;

  return (
    <section aria-labelledby="sim-controls" className="rounded-xl border border-border bg-bg p-4">
      <h2 id="sim-controls" className="eyebrow mb-3">Simulation controls</h2>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label id="scenario-label" className="text-xs text-ink-secondary">Scenario</label>
          <Select
            value={control?.scenario_mode ?? "auto"}
            onValueChange={(v) => patch({ scenario_mode: v as ScenarioMode })}
            disabled={disabled}
          >
            <SelectTrigger aria-labelledby="scenario-label"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SCENARIOS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="outline"
          className="w-full border-aqi/40 px-3 text-[13px] text-aqi-ink hover:bg-aqi-soft"
          onClick={inject}
          disabled={disabled || injecting}
        >
          {injecting ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Factory aria-hidden className="h-4 w-4" />}
          {smogActive ? "Smog spike active · re-inject" : "Inject Ennore smog spike"}
        </Button>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label id="speed-label" className="text-xs text-ink-secondary">Speed</label>
            <span className="num text-xs text-ink">{speed.toFixed(1)}×</span>
          </div>
          <Slider
            min={0.5} max={5} step={0.5} value={[speed]} disabled={disabled}
            thumbLabel="Simulation speed"
            aria-labelledby="speed-label"
            onValueChange={([v]) => {
              setSpeed(v);
              clearTimeout(speedTimer.current);
              speedTimer.current = setTimeout(() => patch({ speed: v }), 250);
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="throttle-switch" className="text-xs text-ink-secondary">
            Alert throttle <span className="num text-ink-muted">120 s</span>
          </label>
          <Switch
            id="throttle-switch" disabled={disabled}
            checked={control?.throttle_enabled ?? true}
            onCheckedChange={(v) => patch({ throttle_enabled: v })}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="email-switch" className="text-xs text-ink-secondary">
            Email alerts
            {!emailAvailable && <span className="block text-[11px] text-ink-muted">SMTP not set in .env</span>}
          </label>
          <Switch
            id="email-switch" disabled={disabled || !emailAvailable}
            checked={control?.email_enabled ?? false}
            onCheckedChange={(v) => patch({ email_enabled: v })}
          />
        </div>
      </div>
    </section>
  );
}
