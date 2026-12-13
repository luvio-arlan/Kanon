import { useEffect } from "react";
import { flushUsage, isTrackedPath, preloadUsageTransport } from "../lib/usage-tracker";

const FLUSH_INTERVAL_MS = 60_000;
const TRANSPORT_PRELOAD_MS = 3_000;

export function useUsageFlush(): void {
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flushUsage();
    };
    const timer = window.setInterval(flushUsage, FLUSH_INTERVAL_MS);
    const preload = window.setTimeout(() => {
      if (isTrackedPath(window.location.pathname)) void preloadUsageTransport();
    }, TRANSPORT_PRELOAD_MS);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushUsage);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(preload);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushUsage);
    };
  }, []);
}
