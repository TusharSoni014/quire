import { describe, expect, it } from "vitest";

import { withStrictSsl } from "@/lib/database-url";

const base = "postgresql://someone:secret@db.example.com/quire";

describe("the database address", () => {
  it("asks for the strict SSL mode by name", () => {
    expect(withStrictSsl(`${base}?sslmode=require&channel_binding=require`)).toBe(
      `${base}?sslmode=verify-full&channel_binding=require`,
    );
    expect(withStrictSsl(`${base}?application_name=quire&sslmode=prefer`)).toBe(
      `${base}?application_name=quire&sslmode=verify-full`,
    );
  });

  it("leaves every other choice alone", () => {
    for (const address of [
      base,
      `${base}?sslmode=disable`,
      `${base}?sslmode=verify-full`,
      `${base}?uselibpqcompat=true&sslmode=require`,
    ]) {
      expect(withStrictSsl(address)).toBe(address);
    }
  });
});
