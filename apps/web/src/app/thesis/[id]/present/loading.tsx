export default function PresentLoading() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-6 bg-canvas px-6 py-12">
      <div className="h-6 w-32 animate-pulse rounded-badge bg-surface" />
      <div className="h-10 w-2/3 animate-pulse rounded-control bg-surface" />
      <div className="h-56 animate-pulse rounded-card border border-hairline bg-surface" />
      <div className="h-44 animate-pulse rounded-card border border-hairline bg-surface" />
    </main>
  );
}
