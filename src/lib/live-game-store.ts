"use client";

import { useMemo, useSyncExternalStore } from "react";
import { LIVE_GAME } from "@/data/demo";
import type { DraftEvent, GameEvent, LiveGame } from "@/lib/game-sim";

// 해커톤 초안: 기록원이 추가한 타석은 이 브라우저의 localStorage에만 둔다.
// 여러 기기에서 공유하려면 이 파일만 DB 호출로 바꾼다.
const KEY = "afk.liveGame.g1.v3";
const EVENT = "afk:live-game";

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function write(list: GameEvent[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 저장 불가 환경(시크릿 모드 등)에서는 무시
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** 기본 데모 기록 + 이 브라우저에서 추가한 기록을 합친 진행 중 경기 */
export function useLiveGame(): { game: LiveGame; addedIds: Set<string> } {
  const raw = useSyncExternalStore(subscribe, read, () => "[]");
  return useMemo(() => {
    let added: GameEvent[] = [];
    try {
      added = JSON.parse(raw) as GameEvent[];
    } catch {}
    return {
      game: { ...LIVE_GAME, events: [...LIVE_GAME.events, ...added] },
      addedIds: new Set(added.map((e) => e.id)),
    };
  }, [raw]);
}

/** 기록 여러 개를 한 묶음으로 추가하고, 새 기록들의 id를 돌려준다 */
export function addEvents(drafts: DraftEvent[]): string[] {
  const batch = `rec-${Date.now()}`;
  const events = drafts.map((d, i) => ({ ...d, id: `${batch}-${i}`, batch }) as GameEvent);
  write([...(JSON.parse(read()) as GameEvent[]), ...events]);
  return events.map((e) => e.id);
}

/** 이 브라우저에서 추가한 마지막 묶음만 취소할 수 있다 */
export function undoLastBatch() {
  const list = JSON.parse(read()) as GameEvent[];
  const last = list.at(-1)?.batch;
  write(last ? list.filter((e) => e.batch !== last) : list.slice(0, -1));
}

export function resetAddedEvents() {
  write([]);
}
