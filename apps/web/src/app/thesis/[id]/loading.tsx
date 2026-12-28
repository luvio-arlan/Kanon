const STEPS = ["s1", "s2", "s3", "s4", "s5"];

export default function ThesisCanvasLoading() {
  return (
    <div className="kanon-workbench flex h-dvh w-full overflow-hidden bg-canvas">
      <aside className="hidden h-full w-[236px] shrink-0 flex-col gap-3 p-3 lg:flex">
        <div className="kanon-shimmer h-7 w-24 rounded-control" />
        <div className="kanon-shimmer h-12 w-full rounded-control" />
        <div className="space-y-1 pt-3">
          {STEPS.map((k) => (
            <div key={k} className="kanon-shimmer h-9 w-full rounded-control" />
          ))}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:p-2 lg:pl-0">
        <div className="kanon-topbar-glass h-14 shrink-0 border-b border-hairline px-4 lg:hidden" />
        <main className="min-w-0 flex-1 overflow-hidden bg-surface lg:rounded-sheet lg:shadow-sheet">
          <div className="flex h-13 items-center border-b border-hairline px-5 sm:px-8 lg:px-10">
            <div className="kanon-shimmer h-5 w-72 max-w-full rounded-badge" />
          </div>
          <div className="mx-auto w-full max-w-[1440px] space-y-8 px-5 pt-6 sm:px-8 lg:px-10">
            <div className="flex gap-5">
              {STEPS.map((k) => (
                <div key={k} className="kanon-shimmer h-7 flex-1 rounded-badge" />
              ))}
            </div>
            <div className="kanon-shimmer h-9 w-64 max-w-full rounded-control" />
            <div className="kanon-shimmer h-56 w-full rounded-card" />
            <div className="kanon-shimmer h-40 w-full rounded-card" />
          </div>
        </main>
      </div>
    </div>
  );
}
