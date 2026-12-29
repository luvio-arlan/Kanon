import { WorkbenchSkeleton } from "@kanon/ui";

const ROWS = ["a", "b", "c", "d"];

function ScoreSkeleton() {
  return (
    <div className="-mx-3 divide-y divide-hairline border-y border-hairline">
      {ROWS.map((k) => (
        <div key={k} className="flex h-24 items-center gap-4 px-3">
          <div className="kanon-shimmer size-10 shrink-0 rounded-control" />
          <div className="w-44 shrink-0 space-y-2">
            <div className="kanon-shimmer h-5 w-24 rounded-badge" />
            <div className="kanon-shimmer h-3.5 w-36 rounded-badge" />
          </div>
          <div className="kanon-shimmer h-2 flex-1 rounded-pill" />
          <div className="kanon-shimmer hidden h-5 w-56 rounded-badge sm:block" />
        </div>
      ))}
    </div>
  );
}

export default function CockpitLoading() {
  return (
    <WorkbenchSkeleton navRows={9}>
      <div className="mx-auto w-full max-w-[1480px] space-y-5 px-5 pt-6 sm:px-8 lg:px-12 lg:pt-9">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-2">
          <div className="space-y-2">
            <div className="kanon-shimmer h-10 w-44 rounded-control" />
            <div className="kanon-shimmer h-4 w-24 rounded-badge" />
          </div>
          <div className="kanon-shimmer h-10 w-96 max-w-full rounded-control" />
        </div>
        <div className="grid grid-cols-2 gap-3 pb-6 @3xl:grid-cols-4 @3xl:gap-4">
          {ROWS.map((k) => (
            <div key={k} className="kanon-shimmer h-32 rounded-card" />
          ))}
        </div>
        <ScoreSkeleton />
      </div>
    </WorkbenchSkeleton>
  );
}
