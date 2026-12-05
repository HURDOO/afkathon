"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { PlateAppearance } from "@/lib/types";

// 해커톤 초안: 기록원이 새로 저장한 타석은 이 브라우저의 localStorage에만 둔다.
// 팀 간 공유가 필요해지면 이 파일만 DB 호출로 바꾼다.
const KEY = "afk.savedRecords.v1";
const EVENT = "afk:records";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useSavedRecords(): PlateAppearance[] {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => {
    try {
      return JSON.parse(raw) as PlateAppearance[];
    } catch {
      return [];
    }
  }, [raw]);
}

export function saveRecord(record: PlateAppearance) {
  try {
    const list = JSON.parse(read()) as PlateAppearance[];
    localStorage.setItem(KEY, JSON.stringify([...list, record]));
  } catch {
    // 저장 불가 환경(시크릿 모드 등)에서는 무시
  }
  window.dispatchEvent(new Event(EVENT));
}
