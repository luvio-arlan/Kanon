import { LabRoom } from "@/features/strategy-lab";

const METRICS = ["m1", "m2", "m3", "m4", "m5", "m6"];
const FIELDS = ["f1", "f2", "f3", "f4", "f5"];

function LabSidebarSkeleton() {
  return (
    <aside className="flex min-w-0 shrink-0 flex-col gap-5 px-4 pb-6 pt-5 lg:h-full lg:w-80">
      <div className="flex h-8 items-center px-1">
        <div className="kanon-shimmer h-6 w-28 rounded-badge" />
      </div>
      <h1 className="sr-only">策略实验室</h1>
      <div className="kanon-shimmer h-7 w-32 rounded-badge" />
      {FIELDS.map((key) => (
        <div key={key} className="kanon-shimmer h-10 w-full rounded-control" />
      ))}
    </aside>
  );
}

export default function LabLoading() {
  return (
    <LabRoom busy sidebar={<LabSidebarSkeleton />}>
      <div className="space-y-5 p-5 lg:p-8">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {METRICS.map((k) => (
            <div key={k} className="kanon-shimmer h-[92px] rounded-card" />
          ))}
        </div>
        <div className="kanon-shimmer h-72 rounded-card" />
      </div>
    </LabRoom>
  );
}
