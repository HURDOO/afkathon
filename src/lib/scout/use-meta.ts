"use client";
import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";

export interface Meta {
  playerCount: number;
  videoCount: number;
  mailTo: string;
  mailConfigured: boolean;
  dbConfigured: boolean;
  dataset: "data" | "fixtures" | "samples";
  sourceLabel: string;
  fixtures: boolean;
}

const Ctx = createContext<Meta | null>(null);

/** 서버 설정(데이터 묶음·메일 기본 주소 등)을 한 번만 불러와 모든 화면이 나눠 쓴다 */
export function MetaProvider({ children }: { children: ReactNode }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => {
    fetch("/api/scout/meta").then((r) => r.json() as Promise<Meta>).then(setMeta).catch(() => {});
  }, []);
  return createElement(Ctx.Provider, { value: meta }, children);
}

export const useMeta = () => useContext(Ctx);

/** 기록 출처 이름. 실데이터면 "공식 기록" */
export const useSourceLabel = () => useContext(Ctx)?.sourceLabel ?? "공식 기록";
