"use client";
import { RecoveryPanel, type RecoveryProps } from "@/shared/components/recovery-panel";
import "./globals.css";
export default function ErrorBoundary(props: RecoveryProps) {
  return (
    <html lang="zh-CN">
      <body>
        <RecoveryPanel {...props} scope="global" />
      </body>
    </html>
  );
}
