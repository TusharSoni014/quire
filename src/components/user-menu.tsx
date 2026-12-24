"use client";

import { LogOutIcon } from "lucide-react";
import { signOut } from "next-auth/react";

import { PersonAvatar } from "@/components/person-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Person } from "@/lib/api";

export function signOutNow() {
  return signOut({ callbackUrl: "/" });
}

export function UserMenu({ user, onSignOut = signOutNow }: { user: Person; onSignOut?: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account"
        // A block, or the photo sits on a line of text and rides above its neighbours.
        className="block shrink-0 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        <PersonAvatar person={user} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate font-medium text-foreground">{user.name ?? "Your account"}</span>
          <span className="block truncate text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onSignOut()}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
