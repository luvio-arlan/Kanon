const ROWS = ["a", "b", "c", "d"];
const NAV = ["a", "b", "c", "d", "e", "f"];

function SidebarSkeleton() {
  return (
    <aside className="hidden h-full w-[236px] shrink-0 flex-col gap-3 p-3 lg:flex">
      <div className="kanon-shimmer h-7 w-28 rounded-control" />
      <div className="kanon-shimmer h-9 w-full rounded-control" />
      <div className="space-y-1 pt-3">
        {NAV.map((k) => (
          <div key={k} className="kanon-shimmer h-9 w-full rounded-control" />
        ))}
      </div>
      <div className="kanon-shimmer mt-auto h-10 w-full rounded-control" />
    </aside>
  );
}

function ScoreSkeleton() {
  return (
    <div className="relative divide-y divide-hairline border-y border-hairline">
      <div className="absolute inset-y-0 left-1/2 hidden w-px bg-strong lg:block" />
      {ROWS.map((k) => (
        <div key={k} className="flex h-[84px] items-center gap-8">
          <div className="w-44 shrink-0 space-y-2">
            <div className="kanon-shimmer h-5 w-24 rounded-badge" />
            <div className="kanon-shimmer h-3.5 w-36 rounded-badge" />
          </div>
          <div className="kanon-shimmer h-1.5 flex-1 rounded-pill" />
          <div className="kanon-shimmer hidden h-5 w-56 rounded-badge sm:block" />
        </div>
      ))}
    </div>
  );
}

export default function CockpitLoading() {
  return (
    <div className="kanon-workbench flex h-dvh w-full overflow-hidden bg-canvas">
      <SidebarSkeleton />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:p-2 lg:pl-0">
        <div className="kanon-topbar-glass h-14 shrink-0 border-b border-hairline px-4 lg:hidden" />
        <main className="min-w-0 flex-1 overflow-hidden bg-surface lg:rounded-sheet lg:shadow-sheet">
          <div className="mx-auto w-full max-w-[1480px] space-y-7 px-5 pt-5 sm:px-8 lg:px-10 lg:pt-7">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="kanon-shimmer h-8 w-44 rounded-control" />
                <div className="kanon-shimmer h-4 w-72 max-w-full rounded-badge" />
              </div>
              <div className="kanon-shimmer h-10 w-72 max-w-full rounded-control" />
            </div>
            <ScoreSkeleton />
          </div>
        </main>
      </div>
    </div>
  );
}
