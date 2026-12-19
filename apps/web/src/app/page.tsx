import { countUnreadInboxItems, listGlossaryTerms, listTheses } from "@kanon/core/db";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getServerAuthContext } from "@/app/api/_lib/auth-session";
import { withUserDb } from "@/app/api/_lib/db-context";
import { buildCockpitViewSearch, CockpitShell, parseCockpitViewState } from "@/features/cockpit";
import CockpitLoading from "./cockpit-loading";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}
export default function HomePage(props: HomePageProps) {
  return (
    <Suspense fallback={<CockpitLoading />}>
      <CockpitPage {...props} />
    </Suspense>
  );
}
async function CockpitPage({ searchParams }: HomePageProps) {
  const [auth, params] = await Promise.all([getServerAuthContext(), searchParams]);
  const initialView = parseCockpitViewState(params);
  if (!auth.user) {
    const search = buildCockpitViewSearch(initialView);
    redirect(search ? `/login?next=${encodeURIComponent(`/${search}`)}` : "/login");
  }
  const userId = auth.user.id;
  const [theses, glossary, initialUnreadInboxCount] = await withUserDb(userId, (tx) =>
    Promise.all([listTheses(tx, userId), listGlossaryTerms(tx), countUnreadInboxItems(tx, userId)]),
  );
  return (
    <CockpitShell
      initialTheses={theses}
      glossary={glossary}
      currentUser={auth.user}
      initialView={initialView}
      initialUnreadInboxCount={initialUnreadInboxCount}
    />
  );
}
