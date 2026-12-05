import { useEffect } from "react";
import { toast } from "sonner";
import { WS_URL } from "./api";
import { useLive, type SnapshotMsg, type TickMsg } from "@/store/live";
import type { Alert, LiveEvent, Mission } from "./types";

type Msg =
  | SnapshotMsg
  | TickMsg
  | { type: "alert"; alert: Alert }
  | { type: "alert_update"; alert: Alert }
  | { type: "mission_update"; payload: Mission }
  | { type: "pre_arrival"; payload: { message: string; callsign: string; device_id: string } }
  | { type: "dispatch_queued"; payload: { device_id: string; reason: string } }
  | { type: "event"; event: LiveEvent }
  | { type: "bed_update" };

/** Connects to /ws/live with exponential backoff and feeds the Zustand store. */
export function useLiveSocket() {
  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const store = useLive.getState;

    const connect = () => {
      store().setConnection(retry === 0 ? "connecting" : "reconnecting");
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        retry = 0;
        store().setConnection("live");
      };
      ws.onmessage = (ev) => {
        let msg: Msg;
        try { msg = JSON.parse(ev.data as string) as Msg; } catch { return; }
        const s = store();
        switch (msg.type) {
          case "snapshot": s.applySnapshot(msg); break;
          case "tick": s.applyTick(msg); break;
          case "alert":
            s.addAlert(msg.alert);
            if (msg.alert.level === "Critical") {
              toast.error(`Critical · ${msg.alert.device_id}`, {
                id: msg.alert.id,
                description: `${msg.alert.locality ?? msg.alert.zone_name} — ${msg.alert.reasons[0] ?? "Risk engine verdict"}`,
                action: { label: "View", onClick: () => s.select(msg.alert.device_id, msg.alert.id) },
              });
            }
            break;
          case "alert_update": s.updateAlert(msg.alert); break;
          case "mission_update": s.upsertMission(msg.payload); break;
          case "pre_arrival":
            toast.info(msg.payload.message, { description: `${msg.payload.callsign} for ${msg.payload.device_id}` });
            break;
          case "event": s.addEvent(msg.event); break;
          default: break;
        }
      };
      ws.onclose = () => {
        if (closed) return;
        retry += 1;
        store().setConnection(retry > 6 ? "offline" : "reconnecting");
        timer = setTimeout(connect, Math.min(10000, 500 * 2 ** retry));
      };
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      ws?.close();
    };
  }, []);
}
