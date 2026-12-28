import { useEffect, useRef } from "react";

/** Everything on screen that can be loaded again when the student pulls down at the top. */
const loaders = new Set<() => unknown>();

export function onRefresh(load: () => unknown): () => void {
  loaders.add(load);
  return () => { loaders.delete(load); };
}

/** Component version: reloads with the newest `load` for as long as it is mounted. */
export function useOnRefresh(load: () => unknown) {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => onRefresh(() => latest.current()), []);
}

export async function refreshAll(): Promise<void> {
  await Promise.allSettled([...loaders].map(async (load) => load()));
}
