export default function CockpitLoading() {
  return (
    <div className="kanon-ambient-canvas flex h-dvh w-full overflow-hidden bg-canvas">
      <aside className="hidden h-full w-[276px] shrink-0 p-4 pr-0 lg:flex">
        <div className="kanon-surface-specular flex h-full w-full flex-col gap-4 rounded-card border border-hairline bg-sidebar p-4 shadow-sidebar">
          <div className="kanon-shimmer h-8 w-32 rounded-control" />
          <div className="kanon-shimmer h-10 w-full rounded-control" />
          <div className="space-y-1.5 pt-2">
            {["a", "b", "c", "d", "e"].map((k) => (
              <div key={k} className="kanon-shimmer h-10 w-full rounded-control" />
            ))}
          </div>
          <div className="mt-auto space-y-2">
            <div className="kanon-shimmer h-10 w-full rounded-control" />
            <div className="kanon-shimmer h-10 w-full rounded-control" />
          </div>
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="kanon-topbar-glass h-14 shrink-0 border-b border-hairline px-4 lg:hidden" />
        <main className="min-w-0 flex-1 overflow-hidden px-5 pb-10 pt-5 sm:px-8 lg:px-9">
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5 pt-1">
              <div className="space-y-2">
                <div className="kanon-shimmer h-8 w-44 rounded-control" />
                <div className="kanon-shimmer h-4 w-72 rounded-badge" />
              </div>
              <div className="flex items-center gap-2">
                <div className="kanon-shimmer h-10 w-48 rounded-control" />
                <div className="kanon-shimmer h-10 w-24 rounded-control" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
              {["c1", "c2", "c3", "c4"].map((k) => (
                <div
                  key={k}
                  className="kanon-surface-specular kanon-shimmer h-[276px] rounded-card border border-hairline bg-surface"
                />
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
