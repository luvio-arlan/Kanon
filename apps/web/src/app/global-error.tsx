"use client";
import { ThemeProvider } from "@kanon/ui/theme";
import { RecoveryPanel, type RecoveryProps } from "@/shared/components/recovery-panel";
import "./globals.css";
export default function ErrorBoundary(props: RecoveryProps) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-dvh bg-canvas text-ink-primary antialiased">
        <ThemeProvider>
          <RecoveryPanel {...props} scope="global" />
        </ThemeProvider>
      </body>
    </html>
  );
}
