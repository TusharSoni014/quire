"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LinkIcon, UserPlusIcon, UsersIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PersonAvatar } from "@/components/person-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, errorMessage, type Person, type Share } from "@/lib/api";
import { announceChange } from "@/lib/document-cache";
import { displayName } from "@/lib/format";
import { SHARE_ROLES, type ShareRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const nameOf = (role: ShareRole) => SHARE_ROLES.find((entry) => entry.role === role)?.name ?? "Can view";

export function ShareDialog({
  documentId,
  title,
  owner,
  userId,
  canShare,
}: {
  documentId: string;
  title: string;
  owner: Person;
  userId: string;
  canShare: boolean;
}) {
  const queryClient = useQueryClient();
  const sharesKey = ["shares", documentId];
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("EDITOR");

  const shares = useQuery({
    queryKey: sharesKey,
    queryFn: () => api.listShares(documentId),
    enabled: isOpen,
  });
  const showShares = (next: Share[]) => {
    queryClient.setQueryData(sharesKey, next);
    announceChange(queryClient, { id: documentId, what: "shared" });
  };

  const add = useMutation({
    mutationFn: () => api.addShare(documentId, { email, role }),
    onSuccess: (next) => {
      showShares(next);
      toast.success(`Shared with ${email.trim()}`);
      setEmail("");
    },
  });
  const change = useMutation({
    mutationFn: (input: { userId: string; role: ShareRole }) =>
      api.updateShare(documentId, input.userId, input.role),
    onSuccess: showShares,
    onError: (error) => toast.error(errorMessage(error)),
  });
  const remove = useMutation({
    mutationFn: (personId: string) => api.removeShare(documentId, personId),
    onSuccess: (_result, personId) =>
      showShares((shares.data ?? []).filter((share) => share.user.id !== personId)),
    onError: (error) => toast.error(errorMessage(error)),
  });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/documents/${documentId}`);
      toast.success("Link copied. It opens only for people with access.");
    } catch {
      toast.error("Your browser didn't allow copying. Copy the address from the address bar.");
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (open) {
          setEmail("");
          add.reset();
        }
        setIsOpen(open);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={canShare ? "default" : "outline"} className="px-3.5 max-[30rem]:px-2.5">
          {canShare ? <UserPlusIcon /> : <UsersIcon />}
          <span className="max-[30rem]:sr-only">{canShare ? "Share" : "People"}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="grid-cols-1 gap-5 p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug">
            {canShare ? "Share" : "Who can open"} “{title}”
          </DialogTitle>
          <DialogDescription>
            {canShare
              ? "Add people by the email they use for Quire."
              : "The owner and people who manage this document decide who has access."}
          </DialogDescription>
        </DialogHeader>

        {canShare ? (
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              add.mutate();
            }}
          >
            {/* On a phone the email gets a line of its own. */}
            <div className="flex flex-wrap gap-2">
              <Input
                type="email"
                required
                value={email}
                placeholder="name@example.com"
                aria-label="Email to share with"
                aria-invalid={add.isError}
                aria-describedby="share-error"
                className="h-9 basis-full sm:flex-1 sm:basis-0"
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (add.isError) add.reset();
                }}
              />
              <RoleSelect
                value={role}
                label="Access for the new person"
                className="flex-1 sm:flex-none"
                onChange={setRole}
              />
              <Button type="submit" className="h-9" disabled={add.isPending}>
                {add.isPending ? "Adding…" : "Add"}
              </Button>
            </div>
            <p id="share-error" role="alert" className="text-sm text-destructive empty:hidden">
              {add.isError ? errorMessage(add.error) : null}
            </p>
          </form>
        ) : null}

        <div>
          <h3 className="text-sm font-medium">People with access</h3>
          {/* The padding keeps focus rings inside the scrolling box. */}
          <ul className="-mx-1 mt-2 grid max-h-64 grid-cols-1 gap-1 overflow-y-auto p-1">
            <PersonRow person={owner} isYou={owner.id === userId}>
              <span className="px-2 text-sm text-muted-foreground">Owner</span>
            </PersonRow>
            {shares.data?.map((share) => (
              <PersonRow key={share.user.id} person={share.user} isYou={share.user.id === userId}>
                {canShare && share.user.id !== userId ? (
                  <>
                    <RoleSelect
                      value={share.role}
                      label={`Access for ${displayName(share.user)}`}
                      onChange={(next) => change.mutate({ userId: share.user.id, role: next })}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${displayName(share.user)}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(share.user.id)}
                    >
                      <XIcon />
                    </Button>
                  </>
                ) : (
                  <span className="px-2 text-sm text-muted-foreground">
                    {nameOf(share.role)}
                  </span>
                )}
              </PersonRow>
            ))}
          </ul>
          {shares.isPending ? <p className="px-1 text-sm text-muted-foreground">Loading people…</p> : null}
          {shares.isError ? (
            <p className="px-1 text-sm text-destructive">{errorMessage(shares.error)}</p>
          ) : null}
        </div>

        <Button variant="outline" className="justify-self-start" onClick={copyLink}>
          <LinkIcon /> Copy link
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function PersonRow({
  person,
  isYou,
  children,
}: {
  person: Person;
  isYou: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2 py-1 sm:gap-3">
      <PersonAvatar person={person} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-medium">
          {displayName(person)}
          {isYou ? " (you)" : ""}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
      </span>
      {children}
    </li>
  );
}

function RoleSelect({
  value,
  label,
  className,
  onChange,
}: {
  value: ShareRole;
  label: string;
  className?: string;
  onChange: (role: ShareRole) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as ShareRole)}>
      <SelectTrigger
        aria-label={label}
        className={cn("w-34 shrink-0 data-[size=default]:h-9 sm:w-36", className)}
      >
        <SelectValue>{nameOf(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {SHARE_ROLES.map(({ role, name, detail }) => (
          <SelectItem key={role} value={role} textValue={name} className="py-1.5 pr-9 pl-2">
            <span className="grid gap-0.5 text-left leading-tight">
              {name}
              <span className="text-xs text-muted-foreground">{detail}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
