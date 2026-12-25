'use client';

import { useEffect, useState } from 'react';
import { ApiResponseError, apiRequest } from '@/lib/api-client';
import { GPS_INTERVAL_MS, GPS_REQUEST_TIMEOUT_MS, type LiveLocation } from '@/lib/live-gps';

type Feed<T> = { endpoint: string; data: T | null; age: number; error?: string };
export const trackingDenied = 'Tracking access denied';
export const trackingDisconnected = 'Disconnected from the location service';

export function useGpsFeed<T>(endpoint: string, locations: (data: T) => (LiveLocation | null)[]) {
  const [feed, setFeed] = useState<Feed<T> | null>(null);
  useEffect(() => {
    let active: AbortController | undefined;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;

    const stop = () => {
      active?.abort();
      active = undefined;
      clearTimeout(pollTimer);
      clearTimeout(expiryTimer);
    };

    const poll = async () => {
      if (active || document.hidden) return;
      const controller = new AbortController();
      active = controller;
      const started = performance.now();
      const updateAge = (data: T) => {
        const age = performance.now() - started;
        setFeed({ endpoint, data, age });
        const deadlines = locations(data).flatMap(fix => fix && fix.validForMs > age ? [fix.validForMs] : []);
        if (deadlines.length) expiryTimer = setTimeout(() => updateAge(data), Math.ceil(Math.min(...deadlines) - age));
      };
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(GPS_REQUEST_TIMEOUT_MS)]);
        const result = await apiRequest<T>(endpoint, { signal });
        if (controller.signal.aborted) return;
        clearTimeout(expiryTimer);
        updateAge(result);
      } catch (error) {
        if (controller.signal.aborted) return;
        clearTimeout(expiryTimer);
        setFeed({ endpoint, data: null, age: 0, error: error instanceof ApiResponseError &&
          [401, 403].includes(error.status) ? trackingDenied : trackingDisconnected });
      } finally {
        if (active === controller) {
          active = undefined;
          pollTimer = setTimeout(poll, GPS_INTERVAL_MS);
        }
      }
    };

    const visibilityChanged = () => {
      stop();
      if (document.hidden) setFeed(null);
      else void poll();
    };
    document.addEventListener('visibilitychange', visibilityChanged);
    void poll();
    return () => {
      document.removeEventListener('visibilitychange', visibilityChanged);
      stop();
    };
  }, [endpoint, locations]);
  return feed?.endpoint === endpoint ? feed : null;
}
