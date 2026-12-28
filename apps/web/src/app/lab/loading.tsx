const METRICS = ["m1", "m2", "m3", "m4", "m5", "m6"];

export default function LabLoading() {
  return (
    <div className="kanon-workbench min-h-dvh bg-canvas">
      <div className="flex h-14 items-center px-4 lg:px-5">
        <div className="kanon-shimmer h-7 w-40 rounded-control" />
      </div>
      <main className="relative grid w-full gap-5 px-4 pb-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:pr-2 lg:pb-2">
        <h1 className="sr-only">策略实验室</h1>
        <div className="kanon-shimmer h-[540px] rounded-card" />
        <div className="space-y-5 rounded-sheet bg-surface p-5 lg:min-h-[calc(100dvh-4rem)] lg:p-8">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {METRICS.map((k) => (
              <div key={k} className="kanon-shimmer h-[92px] rounded-card" />
            ))}
          </div>
          <div className="kanon-shimmer h-72 rounded-card" />
        </div>
      </main>
    </div>
  );
}
