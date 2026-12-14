"use client";

import type { ReactNode, RefObject } from "react";
import { SEASONS, type SakuraApi, type SakuraStatus, type SeasonIndex } from "./sakuraStore";

const SEASON_DOT = ["bg-[#ff8fb8]", "bg-[#7fcf6a]", "bg-[#f29a3a]", "bg-[#bcd6ff]"];

interface Props {
  status: SakuraStatus;
  apiRef: RefObject<SakuraApi | null>;
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 backdrop-blur-md transition hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-pink-300"
    >
      {children}
    </button>
  );
}

export default function SakuraControls({ status, apiRef }: Props) {
  const visible = status.ready;
  const api = () => apiRef.current;

  return (
    <>
      <header
        className={`absolute left-5 top-5 z-10 transition-opacity duration-1000 sm:left-7 sm:top-6 ${
          visible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="flex gap-1" role="group" aria-label="Season">
          {SEASONS.map((name, i) => {
            const active = status.season === i;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => api()?.setSeason(i as SeasonIndex)}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] transition sm:text-[11px] ${
                  active ? "bg-white/10 text-white" : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${SEASON_DOT[i]} ${active ? "opacity-100" : "opacity-40"}`} />
                {name}
              </button>
            );
          })}
        </div>
      </header>

      <div
        className={`absolute bottom-5 right-5 z-10 flex gap-2 transition-opacity duration-1000 sm:bottom-6 sm:right-7 ${
          visible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <IconButton label={status.paused ? "Resume animation (Space)" : "Pause animation (Space)"} onClick={() => api()?.togglePause()}>
          {status.paused ? (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M2.5 1.5v9l8-4.5z" /></svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" /></svg>
          )}
        </IconButton>
        <IconButton label={status.rotating ? "Stop rotation" : "Start rotation"} onClick={() => api()?.toggleRotation()}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            className={status.rotating ? "" : "opacity-40"}
          >
            <ellipse cx="8" cy="8" rx="6.5" ry="2.6" />
            <path d="M12.5 4.2l1.6 1.4-2 .6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </IconButton>
        <IconButton label="Replay growth (R)" onClick={() => api()?.restart()}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <path d="M3 8a5 5 0 1 0 1.6-3.7" />
            <path d="M3 2.5v2.8h2.8" strokeLinejoin="round" />
          </svg>
        </IconButton>
      </div>

      <p
        className={`pointer-events-none absolute bottom-6 left-7 z-10 hidden font-mono text-[10px] tracking-[0.15em] text-zinc-600 transition-opacity duration-1000 sm:block ${
          status.complete ? "opacity-100" : "opacity-0"
        }`}
      >
        drag to orbit · scroll to zoom · space pause · R replay
      </p>
    </>
  );
}
