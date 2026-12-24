import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { displayName } from "@/lib/format";

export function PersonAvatar({
  person,
}: {
  person: { name: string | null; email: string; image: string | null };
}) {
  const initials = displayName(person)
    .split(/[\s@.]+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <Avatar className="size-8">
      {person.image ? <AvatarImage src={person.image} alt="" referrerPolicy="no-referrer" /> : null}
      <AvatarFallback className="bg-lilac text-xs font-semibold text-primary">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}
