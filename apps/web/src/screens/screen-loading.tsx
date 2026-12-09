import { Skeleton } from "@paysplit/ui";
import Image from "next/image";

export function ScreenLoading({ route = false }: { route?: boolean }) {
  return (
    <section
      role="status"
      aria-label="Loading PaySplit"
      className={route ? "mx-auto min-h-dvh max-w-[1600px] px-4 py-6 xl:px-9" : ""}
    >
      <div aria-hidden="true" className="grid gap-4">
        <div className="flex min-h-32 items-center justify-center gap-3 rounded-[20px] border border-border bg-surface px-5">
          <Image
            className="paysplit-loader-mark"
            src="/screens/mark.svg"
            width={38}
            height={38}
            alt=""
            unoptimized
          />
          <p className="text-sm font-semibold text-charcoal">Loading PaySplit</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="grid gap-3 rounded-[20px] border border-border bg-surface p-5">
              <Skeleton className="w-2/5" />
              <Skeleton className="h-7 w-3/5" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 rounded-[20px] border border-border bg-surface p-5">
          <Skeleton className="w-1/3" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="w-1/2" />
        </div>
      </div>
    </section>
  );
}
