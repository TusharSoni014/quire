"use client";

import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import type { Awareness } from "y-protocols/awareness";

import { PersonAvatar } from "@/components/person-avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { placeOfCaret } from "@/lib/live/caret";
import { scrollToPosition } from "@/lib/editor/scroll";
import { useLiveStore, type LivePerson } from "@/stores/live-store";

const MOST_SHOWN = 4;

/** Everyone else who has this document open. Pressing a face goes to where they are. */
export function LivePeople({ editor, awareness, userId }: { editor: Editor; awareness: Awareness; userId: string }) {
  const everyone = useLiveStore((state) => state.people);
  const people = [...new Map(everyone.filter(({ id }) => id !== userId).map((person) => [person.id, person])).values()];

  const goTo = (person: LivePerson) => {
    const caret = placeOfCaret(editor, awareness, person.client);
    if (caret !== null) scrollToPosition(editor, caret);
    else toast.info(`${person.name} is only reading right now.`);
  };

  return (
    <div className={people.length > 0 ? "flex items-center" : "sr-only"} role="group" aria-label="People here now">
      <span aria-live="polite" className="sr-only">
        {people.length > 0 ? `Here now: ${people.map(({ name }) => name).join(", ")}` : ""}
      </span>
      {people.slice(0, MOST_SHOWN).map((person) => (
        <Tooltip key={person.id}>
          <TooltipTrigger
            aria-label={`Go to ${person.name}`}
            style={{ borderColor: person.colour }}
            className="-ml-1.5 rounded-full border-2 bg-background p-px outline-none first-of-type:ml-0 focus-visible:ring-3 focus-visible:ring-ring/40"
            onClick={() => goTo(person)}
          >
            <PersonAvatar person={{ name: person.name, email: person.name, image: person.image }} />
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {person.name} is {person.canEdit ? "here" : "reading"}
          </TooltipContent>
        </Tooltip>
      ))}
      {people.length > MOST_SHOWN ? (
        <span className="ml-1.5 text-sm font-medium" title={people.slice(MOST_SHOWN).map(({ name }) => name).join(", ")}>
          +{people.length - MOST_SHOWN}
        </span>
      ) : null}
    </div>
  );
}
