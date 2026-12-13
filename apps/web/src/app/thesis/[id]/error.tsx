"use client";
import { RecoveryPanel, type RecoveryProps } from "@/shared/components/recovery-panel";
export default function ErrorBoundary(props: RecoveryProps) {
  return <RecoveryPanel {...props} scope="canvas" />;
}
