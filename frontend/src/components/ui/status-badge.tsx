import { STATUS_META } from "@/lib/status";
import type { Status } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  status: Status;
  size?: "sm" | "md";
  pulse?: boolean;
  className?: string;
  label?: string;
}

/** Status is always conveyed by icon + text, never colour alone. */
export function StatusBadge({ status, size = "md", pulse = false, className, label }: Props) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span
      role="status"
      aria-label={`Status: ${label ?? meta.label}`}
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-semibold",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        meta.badge,
        pulse && status === "Critical" && "animate-soft-pulse",
        className,
      )}
    >
      <Icon aria-hidden className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} strokeWidth={2.5} />
      {label ?? meta.label}
    </span>
  );
}

export function StatusDot({ status, className }: { status: Status; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2.5 w-2.5 rounded-full", STATUS_META[status].dot, className)} />;
}
