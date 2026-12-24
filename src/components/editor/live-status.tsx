"use client";

import { Loader2Icon } from "lucide-react";
import { useEffect, useState } from "react";

import { useLiveStore, type LiveStatus } from "@/stores/live-store";

const SLOW_AFTER_MS = 6_000;

type Step = Exclude<LiveStatus, "off" | "live">;

/** At the top of the page while the connection to the other people is being made. */
export function LiveProgress() {
  const status = useLiveStore((state) => state.status);
  if (status === "off" || status === "live") return null;
  return (
    // It has no height of its own, so the text below never moves.
    <div className="pointer-events-none sticky top-1 z-20 flex h-0 justify-center">
      {/* Keyed, so the patience starts over with every step. */}
      <Progress key={status} status={status} />
    </div>
  );
}

function Progress({ status }: { status: Step }) {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <p
      role="status"
      className="mt-2 flex h-9 w-max max-w-full animate-in items-center gap-2 rounded-full border bg-background px-4 text-sm font-medium duration-200 fade-in-0"
    >
      <Loader2Icon aria-hidden="true" className="size-4 shrink-0 animate-spin text-primary" />
      <span className="truncate">
        {describe(status, isSlow)}
        {isSlow ? <span className="font-normal text-muted-foreground"> You can keep writing.</span> : null}
      </span>
    </p>
  );
}

function describe(status: Step, isSlow: boolean) {
  switch (status) {
    case "starting":
      return isSlow ? "The live server is waking up…" : "Starting the live server…";
    case "joining":
      return isSlow ? "Still joining the document…" : "Joining the document…";
    case "waiting":
      return isSlow ? "No connection, still trying…" : "Reconnecting…";
  }
}

/** In the header once everyone's edits come in as they are typed. */
export function LiveBadge() {
  const isLive = useLiveStore((state) => state.status === "live");
  return isLive ? (
    <span
      title="Everyone in this document sees changes as they are typed"
      className="flex animate-in items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground duration-200 fade-in-0"
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
      <span className="sr-only xl:not-sr-only">Live</span>
    </span>
  ) : null;
}
