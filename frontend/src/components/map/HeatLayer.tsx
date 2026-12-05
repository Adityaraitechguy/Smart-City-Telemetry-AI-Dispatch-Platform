import { useEffect } from "react";
import L from "leaflet";
import "leaflet.heat";
import { useMap } from "react-leaflet";

/** AQI heat zones. Points: [lat, lon, intensity 0..1]. */
export function HeatLayer({ points, visible }: { points: [number, number, number][]; visible: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!visible || !points.length) return;
    // leaflet.heat augments L at runtime
    const layer = (L as unknown as { heatLayer: (p: [number, number, number][], o: object) => L.Layer }).heatLayer(points, {
      radius: 45, blur: 35, maxZoom: 13, minOpacity: 0.25,
      gradient: { 0.2: "#FED7AA", 0.5: "#FDBA74", 0.75: "#F97316", 1: "#EA580C" },
    });
    layer.addTo(map);
    return () => { map.removeLayer(layer); };
  }, [map, points, visible]);
  return null;
}
