// Claude at home: the same little robot as in the videos, on the app's own screens.
import { useEffect, useRef } from "preact/hooks";
import { drawBot, poseAt, type Act } from "../render/bot";

export function Claude({ act, size = 132 }: { act: Act; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, k = Math.min(3, window.devicePixelRatio || 1), ctx = c.getContext("2d")!;
    c.width = Math.round(size * k); c.height = Math.round(size * k);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, t0 = performance.now();
    let raf = 0, last = 0;
    const draw = (now: number) => {
      raf = still ? 0 : requestAnimationFrame(draw);
      if (now - last < 30 || document.hidden) return;
      last = now;
      const t = still ? 0.8 : (now - t0) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
      const z = (size * k) / 372; ctx.setTransform(z, 0, 0, z, c.width / 2, c.height * 0.55);
      // he does his thing, then waits, then does it again
      const q = t % 7;
      drawBot(ctx, poseAt([{ t: 0, act }, { t: 2.6, act: "idle" }, { t: 6.8, act }], q), t);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [act, size]);
  return <canvas ref={ref} class="claude" style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true" />;
}
