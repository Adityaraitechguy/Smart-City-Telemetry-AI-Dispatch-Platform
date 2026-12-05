import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Crosshair, Flame, Route as RouteIcon } from "lucide-react";
import { tokens } from "../../../tailwind.config";
import { statusOf, STATUS_META } from "@/lib/status";
import type { Ambulance, Hospital, LiveEvent, Mission, NodeState, Status } from "@/lib/types";
import { cn, fmt } from "@/lib/utils";
import { HeatLayer } from "./HeatLayer";
import { ambulanceIcon, hospitalIcon, nodeIcon, statusShapeSvg } from "./markers";

const CENTER: [number, number] = [13.03, 80.245];

interface Props {
  nodes: NodeState[];
  hospitals: Hospital[];
  ambulances: Ambulance[];
  missions: Mission[];
  events: LiveEvent[];
  selectedId: string | null;
  onSelectNode: (id: string) => void;
}

function Recenter() {
  const map = useMap();
  return (
    <button
      type="button"
      aria-label="Recenter map on Chennai"
      title="Recenter"
      onClick={() => map.setView(CENTER, 11)}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary shadow-card hover:text-ink"
    >
      <Crosshair aria-hidden className="h-4 w-4" />
    </button>
  );
}

/** Map overlay controls; clicks and scrolls must not pan or zoom the map underneath. */
function MapToolbar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);
  return (
    <div ref={ref} className="absolute right-3 top-3 z-[500] flex flex-col gap-2" role="toolbar" aria-label="Map controls">
      {children}
    </div>
  );
}

function Legend() {
  const items: Status[] = ["Normal", "Warning", "Critical", "Offline"];
  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-[500] rounded-xl border border-border bg-surface/95 p-3 shadow-card backdrop-blur" aria-label="Map legend">
      <p className="eyebrow mb-2">Legend</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
        {items.map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span aria-hidden dangerouslySetInnerHTML={{ __html: statusShapeSvg(s, 14) }} />
            {STATUS_META[s].label}
          </li>
        ))}
        <li className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-full bg-gradient-to-br from-[#FED7AA] to-aqi" />AQI heat</li>
        <li className="flex items-center gap-2"><span aria-hidden className="flex h-3.5 w-3.5 items-center justify-center rounded bg-accent-strong text-[9px] font-bold text-white">H</span>ICU beds</li>
        <li className="flex items-center gap-2"><span aria-hidden className="h-0 w-4 border-t-2 border-dashed border-accent-strong" />To scene</li>
        <li className="flex items-center gap-2"><span aria-hidden className="h-0 w-4 border-t-[3px] border-critical" />To ICU</li>
      </ul>
    </div>
  );
}

export function CityMap({ nodes, hospitals, ambulances, missions, events, selectedId, onSelectNode }: Props) {
  const [showHeat, setShowHeat] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);

  const heatPoints = useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = nodes
      .filter((n) => n.local_aqi !== undefined)
      .map((n) => [n.lat, n.lon, Math.min(1, (n.local_aqi ?? 0) / 320)]);
    for (const e of events) pts.push([e.lat, e.lon, 1]);
    return pts;
  }, [nodes, events]);

  const active = missions.filter((m) => m.state !== "COMPLETED");

  return (
    <div className="relative h-full w-full">
      <MapContainer center={CENTER} zoom={11} minZoom={10} maxZoom={16} className="h-full w-full rounded-card" scrollWheelZoom
                    attributionControl>
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          subdomains="abcd"
        />
        <HeatLayer points={heatPoints} visible={showHeat} />
        {events.map((e) => (
          <Circle key={e.id} center={[e.lat, e.lon]} radius={e.radius_km * 1000}
                  pathOptions={{ color: tokens.aqi.DEFAULT, weight: 1.5, dashArray: "6 6", fillOpacity: 0.04 }}>
            <Tooltip direction="top" className="node-tip">{e.label} · +{e.aqi_boost} AQI (simulated)</Tooltip>
          </Circle>
        ))}

        {showRoutes && active.map((m) => (
          <Fragment key={m.id}>
            {m.route_to_scene && (m.state === "DISPATCHED" || m.state === "EN ROUTE (GREEN CORRIDOR)") && (
              <Polyline positions={m.route_to_scene.geometry} pathOptions={{ color: tokens.accent.strong, weight: 3, dashArray: "6 6", opacity: 0.9 }} />
            )}
            {m.route_to_hospital && (
              <Polyline positions={m.route_to_hospital.geometry}
                        pathOptions={{ color: tokens.critical.DEFAULT, weight: m.state === "TRANSPORTING TO ICU" ? 4 : 2, opacity: m.state === "TRANSPORTING TO ICU" ? 0.9 : 0.35 }} />
            )}
          </Fragment>
        ))}

        {hospitals.map((h) => (
          <Marker key={h.id} position={[h.lat, h.lon]} icon={hospitalIcon(h.icu_available)} keyboard={false}>
            <Tooltip direction="top" offset={[10, -10]} className="node-tip">
              <div className="text-xs"><b>{h.short}</b><br />ICU free <span className="num">{h.icu_available}/{h.icu_total}</span> · reserved <span className="num">{h.icu_reserved}</span></div>
            </Tooltip>
          </Marker>
        ))}

        {nodes.map((n) => {
          const st = statusOf(n);
          return (
            <Marker
              key={n.device_id}
              position={[n.lat, n.lon]}
              icon={nodeIcon(st, n.device_id === selectedId)}
              zIndexOffset={st === "Critical" ? 1000 : st === "Warning" ? 500 : 0}
              title={`${n.device_id}, ${n.locality}, ${STATUS_META[st].label}`}
              alt={`${n.device_id} ${STATUS_META[st].label}`}
              eventHandlers={{
                click: () => onSelectNode(n.device_id),
                keypress: (e) => { if ((e.originalEvent as KeyboardEvent).key === "Enter") onSelectNode(n.device_id); },
              }}
            >
              <Tooltip direction="top" offset={[0, -10]} className="node-tip">
                <div className="min-w-[180px] text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="num font-semibold">{n.device_id}</span>
                    <span className={cn("font-semibold", STATUS_META[st].text)}>{STATUS_META[st].label}</span>
                  </div>
                  <div className="text-ink-muted">{n.locality} · {n.zone_name}</div>
                  <div className="num mt-1.5 grid grid-cols-3 gap-2">
                    <span>SpO2<br /><b>{fmt(n.spo2, 1)}%</b></span>
                    <span>HR<br /><b>{fmt(n.heart_rate, 0)}</b></span>
                    <span>AQI<br /><b>{fmt(n.local_aqi, 0)}</b></span>
                  </div>
                </div>
              </Tooltip>
            </Marker>
          );
        })}

        {ambulances.map((a) => (
          <Marker key={a.callsign} position={[a.lat, a.lon]} icon={ambulanceIcon(a.callsign, a.status === "ON MISSION")}
                  zIndexOffset={2000} keyboard={false}>
            <Tooltip direction="top" offset={[0, -12]} className="node-tip">
              <span className="num text-xs font-semibold">{a.callsign}</span>
              <span className="block text-xs text-ink-muted">{a.status === "ON MISSION" ? `On ${a.mission_id}` : `Available · ${a.base}`}</span>
            </Tooltip>
          </Marker>
        ))}

        <MapToolbar>
          <Recenter />
          <button type="button" aria-label="Toggle AQI heat layer" aria-pressed={showHeat} title="AQI heat layer"
                  onClick={() => setShowHeat((v) => !v)}
                  className={cn("flex h-9 w-9 items-center justify-center rounded-lg border shadow-card", showHeat ? "border-aqi/50 bg-aqi-soft text-aqi-ink" : "border-border bg-surface text-ink-secondary")}>
            <Flame aria-hidden className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Toggle ambulance routes" aria-pressed={showRoutes} title="Ambulance routes"
                  onClick={() => setShowRoutes((v) => !v)}
                  className={cn("flex h-9 w-9 items-center justify-center rounded-lg border shadow-card", showRoutes ? "border-accent/50 bg-accent-soft text-accent-strong" : "border-border bg-surface text-ink-secondary")}>
            <RouteIcon aria-hidden className="h-4 w-4" />
          </button>
        </MapToolbar>
      </MapContainer>
      <Legend />
    </div>
  );
}
