import { resolveSignupMode } from "@kanon/core";
import type { Metadata } from "next";
import { AuthPortal } from "@/features/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "登录工作台 — KANON 卡农",
  description: "使用 +86 手机号登录 KANON 独立价值投资研究空间。",
};

export default function LoginPage() {
  return (
    <AuthPortal
      initialMode="login"
      inviteRequired={resolveSignupMode(process.env.KANON_SIGNUP_MODE) === "invite"}
    />
  );
}
