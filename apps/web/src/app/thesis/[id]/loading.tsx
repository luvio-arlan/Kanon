"use client";

import { RoomPart, WorkbenchSkeleton } from "@kanon/ui";
import { useParams } from "next/navigation";
import {
  CompanyIdentityMark,
  CompanyIdentityName,
} from "@/shared/components/company/company-identity";
import { recallCompany } from "@/shared/lib/company/known-companies";

const ROWS = ["r1", "r2", "r3", "r4"];

function OpeningIdentity() {
  const params = useParams<{ id?: string }>();
  const company = recallCompany(params.id);
  if (!company)
    return (
      <>
        <div className="kanon-shimmer size-7 rounded-item" />
        <div className="kanon-shimmer h-5 w-56 max-w-full rounded-badge" />
      </>
    );
  return (
    <>
      <CompanyIdentityMark
        thesisId={company.id}
        ticker={company.ticker}
        size={28}
        className="hidden @3xl:inline-flex"
      />
      <CompanyIdentityName
        thesisId={company.id}
        className="hidden text-base font-semibold tracking-[-0.015em] text-ink-primary @3xl:inline"
      >
        {company.companyName}
      </CompanyIdentityName>
      <span className="font-figure text-sm text-ink-muted">{company.ticker}</span>
    </>
  );
}

export default function ThesisCanvasLoading() {
  return (
    <WorkbenchSkeleton navRows={5}>
      <RoomPart name="ribbon">
        <div className="border-b border-hairline">
          <div className="mx-auto flex min-h-16 w-full max-w-[1480px] items-center gap-3 px-5 py-2.5 sm:px-8 lg:px-12">
            <OpeningIdentity />
          </div>
        </div>
      </RoomPart>
      <div className="mx-auto w-full max-w-[1480px] space-y-6 px-5 pt-8 sm:px-8 lg:px-12">
        <div className="space-y-2">
          <div className="kanon-shimmer h-10 w-64 max-w-full rounded-control" />
          <div className="kanon-shimmer h-5 w-52 max-w-full rounded-badge" />
        </div>
        <div className="flex h-11 items-center border-y border-hairline">
          <div className="kanon-shimmer h-4 w-full max-w-xl rounded-badge" />
        </div>
        <div className="divide-y divide-hairline">
          {ROWS.map((k) => (
            <div key={k} className="flex h-24 items-center justify-between gap-8">
              <div className="w-full max-w-sm space-y-2">
                <div className="kanon-shimmer h-5 w-40 rounded-badge" />
                <div className="kanon-shimmer h-4 w-full rounded-badge" />
              </div>
              <div className="kanon-shimmer h-10 w-52 shrink-0 rounded-control" />
            </div>
          ))}
        </div>
      </div>
    </WorkbenchSkeleton>
  );
}
