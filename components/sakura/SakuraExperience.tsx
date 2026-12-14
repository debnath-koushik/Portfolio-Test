"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import LoadingScreen from "./LoadingScreen";
import SakuraControls from "./SakuraControls";
import type { SakuraApi, SakuraStatus } from "./sakuraStore";

// three.js touches `window`/`document`; keep the whole WebGL scene out of the server render.
const SakuraScene = dynamic(() => import("./SakuraScene"), { ssr: false });

let webglSupport: boolean | undefined;
function detectWebGL() {
  if (webglSupport === undefined) {
    try {
      const c = document.createElement("canvas");
      webglSupport = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}
const noopSubscribe = () => () => {};

const INITIAL: SakuraStatus = { ready: false, stage: 0, complete: false, season: 0, paused: false, rotating: true };

export default function SakuraExperience() {
  const webgl = useSyncExternalStore(noopSubscribe, detectWebGL, () => null);
  const [status, setStatus] = useState<SakuraStatus>(INITIAL);
  const apiRef = useRef<SakuraApi | null>(null);
  const progressRef = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("button, input, textarea")) return;
      if (e.code === "Space") {
        e.preventDefault();
        apiRef.current?.togglePause();
      } else if (e.key === "r" || e.key === "R") {
        apiRef.current?.restart();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (webgl === false) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#05040b] px-6 text-center">
        <p className="max-w-sm text-sm text-zinc-400">
          This experience needs WebGL, which isn&apos;t available in this browser. Try a recent version of Chrome,
          Edge, Firefox or Safari with hardware acceleration enabled.
        </p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_60%,#1a0d22_0%,#05040b_65%)]">
      {webgl && <SakuraScene onStatus={setStatus} apiRef={apiRef} progressRef={progressRef} />}
      <LoadingScreen ready={status.ready} complete={status.complete} stage={status.stage} progressRef={progressRef} />
      <SakuraControls status={status} apiRef={apiRef} />
    </div>
  );
}
