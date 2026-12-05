import { outsToLabel } from "./csv";
import type { Metrics, Player } from "./types";

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** 공식 기록 → 비율 지표. 이닝이 0이면 비율 지표는 계산하지 않는다(null) */
export function computeMetrics(p: Pick<Player, "outs" | "so" | "bb" | "h" | "er">): Metrics {
  const ip = p.outs / 3;
  const per9 = (n: number) => (p.outs > 0 ? round((n * 27) / p.outs) : null);
  return {
    innings: ip,
    inningsLabel: outsToLabel(p.outs),
    k9: per9(p.so),
    bb9: per9(p.bb),
    era: per9(p.er),
    kbb: p.bb > 0 ? round(p.so / p.bb) : null,
    whip: p.outs > 0 ? round(((p.bb + p.h) * 3) / p.outs) : null,
  };
}

export const fmt = (v: number | null, d = 2) => (v === null ? "—" : v.toFixed(d));
