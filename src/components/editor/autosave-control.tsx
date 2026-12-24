"use client";

import { useMutation } from "@tanstack/react-query";
import { ChevronDownIcon, TimerIcon } from "lucide-react";
import { Slider as SliderPrimitive } from "radix-ui";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, errorMessage } from "@/lib/api";
import { formatMinutes } from "@/lib/format";
import { AUTOSAVE_STOPS } from "@/lib/validation";

/** A pill that opens a stepped slider, for choosing how often work is saved. */
export function AutosaveControl({
  minutes,
  onChange,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  const update = useMutation({
    mutationFn: ({ next }: { next: number; previous: number }) =>
      api.updateSettings({ autosaveMinutes: next }),
    onError: (error, { previous }) => {
      onChange(previous);
      toast.error(errorMessage(error));
    },
  });

  // The nearest stop, in case the stored value is between two of them.
  const index = AUTOSAVE_STOPS.reduce(
    (best, stop, i) =>
      Math.abs(stop - minutes) < Math.abs(AUTOSAVE_STOPS[best] - minutes) ? i : best,
    0,
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="rounded-full text-muted-foreground"
          aria-label={`Autosave every ${formatMinutes(minutes)}. Change`}
        >
          <TimerIcon /> {minutes} min <ChevronDownIcon className="size-3.5 max-[30rem]:hidden" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} className="w-80 max-w-[calc(100vw-1.5rem)] gap-0 rounded-2xl p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-muted-foreground">Autosave every</p>
          <p className="text-base font-semibold tabular-nums">{formatMinutes(minutes)}</p>
        </div>

        <SliderPrimitive.Root
          className="relative mt-4 flex h-8 touch-none items-center select-none"
          min={0}
          max={AUTOSAVE_STOPS.length - 1}
          step={1}
          value={[index]}
          onValueChange={([next]) => {
            const chosen = AUTOSAVE_STOPS[next];
            if (chosen === minutes) return;
            onChange(chosen);
            update.mutate({ next: chosen, previous: minutes });
          }}
        >
          <SliderPrimitive.Track className="relative h-8 grow overflow-hidden rounded-full bg-secondary">
            <SliderPrimitive.Range className="absolute h-full rounded-l-full bg-selected" />
            <span aria-hidden="true" className="absolute inset-x-4 inset-y-0 flex items-center justify-between">
              {AUTOSAVE_STOPS.map((stop) => (
                <span key={stop} className="-mx-0.5 size-1 rounded-full bg-foreground/25" />
              ))}
            </span>
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            aria-label="Autosave interval"
            aria-valuetext={formatMinutes(minutes)}
            className="block size-8 cursor-grab rounded-full border-2 border-primary bg-background transition-colors outline-none hover:bg-selected focus-visible:ring-3 focus-visible:ring-ring/40 active:cursor-grabbing"
          />
        </SliderPrimitive.Root>

        <div aria-hidden="true" className="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
          {AUTOSAVE_STOPS.map((stop) => (
            <span key={stop} className="w-8 text-center">
              {stop}
            </span>
          ))}
        </div>
        <p className="mt-4 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
          In between, every change is kept in this browser. Press Ctrl+S to save right away.
        </p>
      </PopoverContent>
    </Popover>
  );
}
