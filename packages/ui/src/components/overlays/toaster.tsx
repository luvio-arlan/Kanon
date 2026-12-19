"use client";

import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "../primitives/theme-provider";

export function Toaster() {
  const { theme } = useTheme();

  return (
    <SonnerToaster
      theme={theme}
      position="bottom-right"
      closeButton
      offset={24}
      duration={8000}
      toastOptions={{
        classNames: {
          toast: "kanon-glass-card !rounded-panel !text-ink-primary !font-sans",
          title: "!text-sm !font-medium !text-ink-primary",
          description: "!text-xs !text-ink-secondary",
          actionButton: "!rounded-control !bg-ink-primary !text-ink-inverse !text-xs !font-medium",
          cancelButton: "!rounded-control !bg-muted !text-ink-secondary !text-xs",
        },
      }}
    />
  );
}
