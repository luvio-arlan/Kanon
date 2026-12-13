"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useUsageFlush } from "../hooks/use-usage-flush";
import { trackUsage } from "../lib/usage-tracker";

export function UsageBeacon() {
  const pathname = usePathname();
  const step = useSearchParams().get("step");
  useUsageFlush();

  useEffect(() => {
    trackUsage("view", step ? `${pathname}?step=${step}` : pathname);
  }, [pathname, step]);

  return null;
}
