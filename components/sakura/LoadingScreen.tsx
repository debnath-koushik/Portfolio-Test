"use client";

import { useEffect, useRef, type RefObject } from "react";

const STAGES = ["Skeleton", "Wood", "Blossoms", "Petals"];

interface Props {
  ready: boolean;
  complete: boolean;
  stage: number;
  progressRef: RefObject<number>;
}

/**
 * Two phases: an opaque loader until the first WebGL frame, then a faint stage + progress
 * indicator over the growing tree, which disappears once the growth sequence completes.
 */
export default function LoadingScreen({ ready, complete, stage, progressRef }: Props) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (complete) return;
    let raf = 0;
    const tick = () => {
      if (bar.current) bar.current.style.transform = `scaleX(${progressRef.current ?? 0})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [complete, progressRef]);

  return (
    <>
      <div
        aria-hidden={ready}
        className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 bg-[#05040b] transition-opacity duration-1000 ${
          ready ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="relative h-10 w-10">
          <span className="absolute inset-0 animate-ping rounded-full bg-pink-300/20" />
          <span className="absolute inset-[30%] rounded-full bg-[#8bff9e] shadow-[0_0_24px_6px_rgba(139,255,158,0.45)]" />
        </div>
        <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-zinc-500">Planting the seed</p>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`pointer-events-none absolute inset-x-0 bottom-7 z-10 flex flex-col items-center gap-2.5 transition-opacity duration-1000 ${
          ready && !complete ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="flex gap-4 font-mono text-[10px] uppercase tracking-[0.25em] sm:text-[11px]">
          {STAGES.map((s, i) => (
            <span
              key={s}
              className={`transition-colors duration-700 ${
                i < stage ? "text-[#8bd99a]" : i === stage ? "text-white" : "text-zinc-600"
              }`}
            >
              {s}
            </span>
          ))}
        </div>
        <div className="h-px w-48 overflow-hidden bg-white/10">
          <div ref={bar} className="h-full origin-left scale-x-0 bg-gradient-to-r from-[#8bff9e] to-[#ff8fb8]" />
        </div>
      </div>
    </>
  );
}
