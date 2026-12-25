"use client";

import { useSyncExternalStore } from "react";

const mobileQuery = "(max-width: 767px)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function snapshot() { return window.matchMedia(mobileQuery).matches; }
function serverSnapshot() { return false; }

export function useLandingMotion() {
  const mobile = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const viewport = {
    once: true,
    margin: (mobile ? "240px 0px 240px 0px" : "0px") as "240px 0px 240px 0px" | "0px",
  };
  function transition(options: { delay?: number; duration: number }) {
    if (!mobile) return options;
    return { ...options, delay: Math.min(Number(options.delay ?? 0), 0.045),
      duration: Math.min(Number(options.duration ?? 0.3), 0.24) };
  }
  return { mobile, viewport, transition };
}
