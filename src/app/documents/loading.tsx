import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading documents" className="flex min-h-dvh flex-col bg-canvas">
      <div className="mx-auto flex h-18 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <Skeleton className="size-8 rounded-full bg-lilac/60" />
      </div>
      <div className="mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-16 sm:px-8">
        <div className="font-heading text-5xl font-bold tracking-tight sm:text-6xl">Documents</div>
        <Skeleton className="mt-8 h-9 w-72 bg-lilac/60" />
        <div className="shelf mt-8">
          {[0, 1, 2, 3].map((book) => (
            <Skeleton key={book} className="aspect-3/4 rounded-r-md rounded-l-sm bg-lilac/60" />
          ))}
        </div>
      </div>
    </div>
  );
}
