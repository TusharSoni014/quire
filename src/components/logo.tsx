import { cn } from "@/lib/utils";

/** Folded sheets held by one stitch, which is what a quire is. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn("size-6", className)}>
      <path
        d="M12 5.5 4 3.5v14l8 3 8-3v-14l-8 2Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M12 8v2.5M12 13v2.5"
        stroke="var(--thread)"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-heading text-xl font-bold tracking-tight", className)}>
      <LogoMark />
      Quire
    </span>
  );
}
