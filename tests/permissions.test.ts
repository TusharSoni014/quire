import { describe, expect, it } from "vitest";

import { can, resolveRole } from "@/lib/permissions";

const document = {
  ownerId: "maya",
  shares: [
    { userId: "arjun", role: "EDITOR" as const },
    { userId: "lena", role: "VIEWER" as const },
    { userId: "noor", role: "COMMENTER" as const },
    { userId: "ravi", role: "MANAGER" as const },
  ],
};

describe("who can do what with a document", () => {
  it("gives each person the role they were granted", () => {
    expect(resolveRole(document, "maya")).toBe("owner");
    expect(resolveRole(document, "arjun")).toBe("editor");
    expect(resolveRole(document, "lena")).toBe("viewer");
    expect(resolveRole(document, "noor")).toBe("commenter");
    expect(resolveRole(document, "ravi")).toBe("manager");
  });

  it("gives a stranger nothing at all", () => {
    const role = resolveRole(document, "stranger");
    expect(role).toBeNull();
    for (const action of ["read", "comment", "edit", "rename", "history", "share", "moderate", "delete"] as const) {
      expect(can(role, action)).toBe(false);
    }
  });

  it("lets viewers read and nothing more", () => {
    expect(can("viewer", "read")).toBe(true);
    expect(can("viewer", "edit")).toBe(false);
    expect(can("viewer", "rename")).toBe(false);
    expect(can("viewer", "comment")).toBe(false);
  });

  it("lets commenters comment without touching the text or its history", () => {
    expect(can("commenter", "comment")).toBe(true);
    expect(can("commenter", "edit")).toBe(false);
    expect(can("commenter", "history")).toBe(false);
  });

  it("lets managers share, but never delete the document", () => {
    expect(can("manager", "share")).toBe(true);
    expect(can("manager", "moderate")).toBe(true);
    expect(can("manager", "delete")).toBe(false);
  });

  it("keeps sharing and deleting away from editors", () => {
    expect(can("editor", "edit")).toBe(true);
    expect(can("editor", "share")).toBe(false);
    expect(can("editor", "delete")).toBe(false);
    expect(can("owner", "share")).toBe(true);
    expect(can("owner", "delete")).toBe(true);
  });

  it("treats the owner as owner even if a share row exists for them", () => {
    const odd = { ownerId: "maya", shares: [{ userId: "maya", role: "VIEWER" as const }] };
    expect(resolveRole(odd, "maya")).toBe("owner");
  });
});
