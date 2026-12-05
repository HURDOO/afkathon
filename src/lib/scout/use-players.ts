"use client";
import { useEffect, useState } from "react";
import type { Metrics, Player } from "./types";

export type PlayerWithMetrics = Player & { metrics: Metrics };

export function usePlayers() {
  const [players, setPlayers] = useState<PlayerWithMetrics[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch("/api/scout/players")
      .then((r) => r.json() as Promise<{ players: PlayerWithMetrics[] }>)
      .then((d) => setPlayers(d.players))
      .catch(() => setError(true));
  }, []);
  return { players, error };
}
