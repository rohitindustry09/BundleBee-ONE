import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/** Lets its height follow its content with a soft transition, so a panel whose content changes grows or shrinks instead of jumping. */
export function SmoothHeight({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const element = inner.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => setHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="bx-smooth" style={height === null ? undefined : { height }}>
      <div ref={inner}>{children}</div>
    </div>
  );
}
