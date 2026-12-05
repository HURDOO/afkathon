"use client";
import { useEffect, useState } from "react";

export interface Meta { playerCount: number; videoCount: number; mailTo: string; mailConfigured: boolean; dbConfigured: boolean; fixtures: boolean }

export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => {
    fetch("/api/scout/meta").then((r) => r.json() as Promise<Meta>).then(setMeta).catch(() => {});
  }, []);
  return meta;
}
