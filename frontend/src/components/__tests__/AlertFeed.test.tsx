import { fireEvent, render, screen, within } from "@testing-library/react";
import { AlertFeed } from "../AlertFeed";
import type { Alert } from "@/lib/types";

const now = Date.now() / 1000;
const mk = (id: string, level: Alert["level"], device: string, extra: Partial<Alert> = {}): Alert => ({
  id, ts: now, sensor_ts: now, device_id: device, zone_name: "North Industrial Belt", locality: "Ennore",
  level, reasons: [level === "Critical" ? "SpO2 88% < 90%" : "HR 108 > 100 bpm"], silent_hypoxia: false,
  heart_rate: 80, spo2: 92, local_aqi: 180, lat: 13.2, lon: 80.3, mission_id: null, ...extra,
});

const alerts = [
  mk("ALT-3", "Critical", "ESP32-N01", { mission_id: "INC-0001" }),
  mk("ALT-2", "Warning", "ESP32-C02"),
  mk("ALT-1", "Critical", "ESP32-B03"),
];

describe("AlertFeed", () => {
  it("lists alerts newest first and highlights critical rows", () => {
    render(<AlertFeed alerts={alerts} onSelect={() => {}} recentCriticalIds={["ALT-3"]} />);
    const rows = within(screen.getByTestId("alert-feed")).getAllByRole("button");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("ESP32-N01");
    expect(rows[0]).toHaveAttribute("data-highlighted", "true");
    expect(rows[1]).not.toHaveAttribute("data-highlighted");
    expect(rows[0]).toHaveTextContent("INC-0001");
    expect(within(rows[0]).getByRole("status")).toHaveClass("animate-soft-pulse");
  });

  it("filters by severity and calls onSelect", () => {
    const onSelect = vi.fn();
    render(<AlertFeed alerts={alerts} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("tab", { name: /Warning/ }));
    const rows = within(screen.getByTestId("alert-feed")).getAllByRole("button");
    expect(rows).toHaveLength(1);
    fireEvent.click(rows[0]);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "ALT-2" }));
  });

  it("shows an empty state", () => {
    render(<AlertFeed alerts={[]} onSelect={() => {}} />);
    expect(screen.getByText("No alerts")).toBeInTheDocument();
  });
});
