import { useEffect, useRef, useState } from "react";

const DURATION_MS = 700;

/** 숫자가 0에서 목표값까지 올라가며 나타난다. 움직임 줄이기 설정이면 바로 보여 준다. */
export function CountUp({
  value,
  format = (n: number) => n.toLocaleString("ko-KR"),
}: {
  value: number;
  format?: (value: number) => string;
}) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !Number.isFinite(value)) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = from.current;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / DURATION_MS);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(start + (value - start) * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else from.current = value;
    };
    frame = requestAnimationFrame(tick);
    // 화면이 가려져 있으면 움직임이 멈출 수 있다. 그때도 최종 값은 반드시 보이게 한다.
    const settle = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      setShown(value);
      from.current = value;
    }, DURATION_MS + 80);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      from.current = value;
    };
  }, [value]);

  const digits = Number.isInteger(value) ? 0 : 1;
  const rounded =
    digits === 0 ? Math.round(shown) : Math.round(shown * 10) / 10;
  return <>{format(rounded)}</>;
}
