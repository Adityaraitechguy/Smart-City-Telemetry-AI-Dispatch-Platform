import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Counts smoothly to the new value; jumps instantly when reduced motion is requested. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || prev.current === value) {
      el.textContent = String(value);
      prev.current = value;
      return;
    }
    const controls = animate(prev.current, value, {
      duration: 0.6,
      ease: "easeOut",
      onUpdate: (v) => { el.textContent = String(Math.round(v)); },
    });
    prev.current = value;
    return () => controls.stop();
  }, [value, reduce]);

  return <span ref={ref} className={className}>{value}</span>;
}
