"use client";
import { THEME_INIT_SCRIPT } from "@kanon/ui/theme";
import { RecoveryPanel, type RecoveryProps } from "@/shared/components/recovery-panel";
import "./globals.css";
export default function ErrorBoundary(props: RecoveryProps) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: Static zero-flash theme bootstrap
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-dvh bg-canvas text-ink-primary antialiased">
        <RecoveryPanel {...props} scope="global" />
      </body>
    </html>
  );
}
