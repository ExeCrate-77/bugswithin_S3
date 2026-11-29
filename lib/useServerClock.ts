'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Returns the current time in ms according to the server, ticking every 250 ms.
 * Returns null until the first sync so server and client render the same markup.
 * Every screen in the room therefore counts down against the same clock, even if
 * a laptop's own clock is a few seconds off.
 */
export function useServerClock(): number | null {
  const [offset, setOffset] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const sync = useCallback(async () => {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/time', { cache: 'no-store' });
      const data = (await res.json()) as { now: number };
      const t1 = Date.now();
      setOffset(data.now - (t0 + t1) / 2);
    } catch {
      /* keep the previous offset */
    }
  }, []);

  useEffect(() => {
    sync();
    const id = setInterval(sync, 60_000);
    return () => clearInterval(id);
  }, [sync]);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);

  void tick;
  return offset === null ? null : Date.now() + offset;
}
