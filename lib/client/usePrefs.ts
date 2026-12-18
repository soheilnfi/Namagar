"use client";
import { useEffect, useState } from "react";
import { DEFAULT_PREFS, type Prefs } from "@/lib/fmt";
export function usePrefs(): Prefs {
  const [p, setP] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => { try { setP({ ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("ng.prefs") || "{}") }); } catch {} }, []);
  return p;
}
export function useJson<T>(url: string | null, every = 0): { data: T | null; error: string | null; reload: () => void } {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null); const [n, setN] = useState(0);
  useEffect(() => {
    if (!url) return; let dead = false;
    const load = () => fetch(url).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); if (!dead) { setData(j); setError(null); } }).catch((e) => !dead && setError(e.message));
    load(); const id = every ? setInterval(load, every) : 0;
    return () => { dead = true; if (id) clearInterval(id); };
  }, [url, every, n]);
  return { data, error, reload: () => setN((x) => x + 1) };
}
