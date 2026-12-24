"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiRequestError } from "@/lib/api";
import { documentsKey, listenForChanges } from "@/lib/document-cache";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            // Asking again won't fix "not allowed" or "not found".
            retry: (count, error) =>
              count < 2 && !(error instanceof ApiRequestError && error.status < 500),
          },
        },
      }),
  );

  useEffect(
    () => listenForChanges(() => void queryClient.invalidateQueries({ queryKey: documentsKey })),
    [queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={400}>{children}</TooltipProvider>
      <Toaster position="bottom-left" />
    </QueryClientProvider>
  );
}
