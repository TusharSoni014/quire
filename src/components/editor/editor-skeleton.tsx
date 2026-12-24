import { LogoMark } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";

/** The editor's own layout with the text still missing, so nothing jumps when it arrives. */
export function EditorSkeleton() {
  return (
    <div role="status" aria-label="Opening document" className="flex h-dvh flex-col overflow-hidden bg-canvas">
      <div className="flex h-[70px] shrink-0 items-center gap-4 px-4 sm:px-5">
        <LogoMark className="m-1 size-8" />
        <Skeleton className="h-6 w-56 bg-lilac/60" />
      </div>
      <div className="flex h-[46px] shrink-0 items-start justify-between px-4 sm:px-5 lg:hidden">
        <Skeleton className="mt-1.5 h-5 w-20 bg-lilac/60" />
        <Skeleton className="h-8 w-48 rounded-full bg-lilac/60" />
      </div>
      <div className="mx-auto h-[46px] shrink-0 w-[calc(100%-1.5rem)] max-w-[620px] rounded-full border bg-background" />
      <div className="px-3 pt-5 sm:px-6">
        <div className="mx-auto h-dvh w-full max-w-[840px] rounded-lg bg-background px-6 py-10 sm:px-20 sm:py-18">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="mt-6 h-4 w-full" />
          <Skeleton className="mt-3 h-4 w-11/12" />
          <Skeleton className="mt-3 h-4 w-4/5" />
        </div>
      </div>
    </div>
  );
}
