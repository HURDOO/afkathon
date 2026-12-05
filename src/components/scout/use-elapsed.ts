"use client";
import { useEffect, useState } from "react";

/** 진행 중일 때 경과 초 */
export function useElapsed(running: boolean) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    const id = setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => {
      clearInterval(id);
      setSec(0);
    };
  }, [running]);
  return sec;
}
