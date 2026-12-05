"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// 같은 페이지 안 플레이어에서 근거 구간만 재생한다 (새 탭·팝업 없음).

interface Clip { src: string; start: number; end: number; label: string }
const Ctx = createContext<{ play: (c: Clip) => void; clip: Clip | null }>({ play: () => {}, clip: null });

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

export function SegmentPlayerProvider({ children }: { children: ReactNode }) {
  const [clip, setClip] = useState<Clip | null>(null);
  const play = useCallback((c: Clip) => setClip({ ...c }), []);
  return <Ctx.Provider value={{ play, clip }}>{children}</Ctx.Provider>;
}

export function usePlaySegment() {
  return useContext(Ctx).play;
}

/** 근거 구간 재생 버튼 */
export function SegmentButton({ src, start, end, label }: Clip) {
  const play = usePlaySegment();
  return (
    <button
      type="button"
      onClick={() => play({ src, start, end, label })}
      className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
    >
      ▶ {fmtTime(start)}–{fmtTime(end)}
    </button>
  );
}

export function SegmentPlayer({ fallbackSrc, sticky = true }: { fallbackSrc?: string; sticky?: boolean }) {
  const { clip } = useContext(Ctx);
  const ref = useRef<HTMLVideoElement>(null);
  const src = clip?.src ?? fallbackSrc;

  useEffect(() => {
    const v = ref.current;
    if (!v || !clip) return;
    const start = () => {
      v.currentTime = clip.start;
      v.play().catch(() => {});
    };
    const stop = () => {
      if (v.currentTime >= clip.end) v.pause();
    };
    if (v.readyState >= 1) start();
    else v.addEventListener("loadedmetadata", start, { once: true });
    v.addEventListener("timeupdate", stop);
    v.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return () => {
      v.removeEventListener("loadedmetadata", start);
      v.removeEventListener("timeupdate", stop);
    };
  }, [clip]);

  if (!src) return null;
  return (
    <figure className={`${sticky ? "sticky top-2 z-10" : ""} overflow-hidden rounded-xl border border-zinc-200 bg-black dark:border-zinc-800`}>
      <video ref={ref} src={src} controls muted playsInline preload="metadata" className="aspect-video w-full" />
      <figcaption className="bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200" aria-live="polite">
        {clip ? `재생 중: ${clip.label} (${fmtTime(clip.start)}–${fmtTime(clip.end)})` : "근거 구간의 ▶ 버튼을 누르면 이 플레이어에서 해당 장면만 재생합니다"}
      </figcaption>
    </figure>
  );
}
