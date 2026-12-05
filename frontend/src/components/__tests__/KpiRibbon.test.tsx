import { render, screen, within } from "@testing-library/react";
import { KpiRibbon } from "../KpiRibbon";

const kpis = { nodes: 20, zones: 4, hospitals: 7, critical: 3, warning: 2, normal: 15 };

describe("KpiRibbon", () => {
  it("renders the six KPI cards with their values", () => {
    render(<KpiRibbon kpis={kpis} nodesOnline={20} bedsFree={12} />);
    expect(screen.getByRole("region", { name: "Key indicators" })).toBeInTheDocument();
    const expected: [string, string][] = [
      ["nodes", "20"], ["zones", "4"], ["hospitals", "7"], ["critical", "3"], ["warning", "2"], ["normal", "15"],
    ];
    for (const [key, value] of expected) {
      expect(within(screen.getByTestId(`kpi-${key}`)).getByText(value)).toBeInTheDocument();
    }
    expect(screen.getByText("20 online")).toBeInTheDocument();
    expect(screen.getByText("12 ICU beds free")).toBeInTheDocument();
  });

  it("shows trend deltas against the 60 s baseline", () => {
    render(<KpiRibbon kpis={kpis} baseline={{ ...kpis, critical: 1, normal: 17 }} />);
    const critical = screen.getByTestId("kpi-critical");
    expect(within(critical).getByText("+2")).toBeInTheDocument();
    expect(within(critical).getByText(/vs 60 s ago/)).toHaveClass("text-critical-ink");
    expect(within(screen.getByTestId("kpi-normal")).getByText("-2")).toBeInTheDocument();
    expect(within(screen.getByTestId("kpi-warning")).getByText(/No change/)).toBeInTheDocument();
  });

  it("renders skeletons before data arrives", () => {
    render(<KpiRibbon kpis={null} />);
    expect(within(screen.getByTestId("kpi-critical")).queryByText(/^\d+$/)).toBeNull();
  });
});
