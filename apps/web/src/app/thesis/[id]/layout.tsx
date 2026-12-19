import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getServerAuthContext } from "@/app/api/_lib/auth-session";
import { readIdentity } from "./identity";

export default async function ThesisLayout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const [{ id }, { user }] = await Promise.all([params, getServerAuthContext()]);
  if (user && !(await readIdentity(id, user.id))) notFound();
  return children;
}
