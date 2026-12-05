import { render, screen } from "@testing-library/react";
import { StatusBadge } from "../ui/status-badge";

describe("StatusBadge", () => {
  it.each(["Normal", "Warning", "Critical", "Offline"] as const)("shows a text label and icon for %s", (status) => {
    const { container } = render(<StatusBadge status={status} />);
    const badge = screen.getByRole("status", { name: `Status: ${status}` });
    expect(badge).toHaveTextContent(status);
    expect(container.querySelector("svg")).not.toBeNull(); // never colour alone
  });

  it("uses the accessible tinted palette and pulses only for Critical", () => {
    const { rerender } = render(<StatusBadge status="Critical" pulse />);
    expect(screen.getByRole("status")).toHaveClass("bg-critical-soft", "text-critical-ink", "animate-soft-pulse");
    rerender(<StatusBadge status="Warning" pulse />);
    expect(screen.getByRole("status")).not.toHaveClass("animate-soft-pulse");
  });
});
