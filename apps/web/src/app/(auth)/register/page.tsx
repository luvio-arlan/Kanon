import { resolveSignupMode } from "@kanon/core";
import type { Metadata } from "next";
import { AuthPortal } from "@/features/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "注册独立空间 — KANON 卡农",
  description: "使用 +86 中国大陆手机号开通 KANON 独立投研空间。",
};

export default function RegisterPage() {
  return (
    <AuthPortal
      initialMode="register"
      inviteRequired={resolveSignupMode(process.env.KANON_SIGNUP_MODE) === "invite"}
    />
  );
}
