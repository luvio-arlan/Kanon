import { resolveSignupMode } from "@kanon/core";
import type { Metadata } from "next";
import { AuthPortal } from "@/features/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "注册独立空间 — KANON 卡农",
  description: "使用 +86 中国大陆手机号开通 KANON 独立投研空间。",
};

interface RegisterPageProps {
  searchParams: Promise<{ invite?: string | string[] }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const { invite } = await searchParams;
  const inviteCode = (Array.isArray(invite) ? invite[0] : invite)?.trim().slice(0, 64) ?? "";
  return (
    <AuthPortal
      initialMode="register"
      inviteRequired={resolveSignupMode(process.env.KANON_SIGNUP_MODE) === "invite"}
      initialInviteCode={inviteCode}
    />
  );
}
