export default function LabLoading() {
  return (
    <div className="kanon-ambient-canvas flex min-h-dvh flex-col bg-canvas">
      <header className="kanon-topbar-glass flex h-14 shrink-0 items-center justify-between border-b border-hairline px-6">
        <div className="kanon-shimmer h-6 w-36 rounded-control" />
        <div className="kanon-shimmer h-8 w-24 rounded-control" />
      </header>
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="kanon-surface-specular kanon-shimmer h-[540px] rounded-card border border-hairline bg-surface" />
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {["m1", "m2", "m3", "m4", "m5", "m6"].map((k) => (
              <div
                key={k}
                className="kanon-surface-specular kanon-shimmer h-[108px] rounded-card border border-hairline bg-surface"
              />
            ))}
          </div>
          <div className="kanon-surface-specular kanon-shimmer h-72 rounded-card border border-hairline bg-surface" />
        </div>
      </main>
    </div>
  );
}
