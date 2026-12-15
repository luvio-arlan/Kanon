export default function PresentLoading() {
  return (
    <div className="kanon-ambient-canvas flex min-h-dvh flex-col bg-canvas">
      <header className="kanon-topbar-glass flex h-14 shrink-0 items-center justify-between border-b border-hairline px-6">
        <div className="kanon-shimmer h-5 w-40 rounded-badge" />
        <div className="kanon-shimmer h-8 w-24 rounded-control" />
      </header>
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 pt-[clamp(40px,10vh,96px)] pb-12">
        <div className="kanon-shimmer h-4 w-28 rounded-badge" />
        <div className="kanon-shimmer h-10 w-2/3 rounded-control" />
        <div className="kanon-surface-specular kanon-shimmer h-52 rounded-card border border-hairline bg-surface" />
        <div className="kanon-surface-specular kanon-shimmer h-40 rounded-card border border-hairline bg-surface" />
      </main>
      <footer className="kanon-topbar-glass flex h-14 shrink-0 items-center justify-between border-t border-hairline px-6">
        <div className="kanon-shimmer h-8 w-64 rounded-control" />
        <div className="kanon-shimmer h-8 w-28 rounded-control" />
      </footer>
    </div>
  );
}
