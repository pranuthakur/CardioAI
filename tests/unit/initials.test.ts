import { describe, expect, it } from "vitest";
import { getInitials } from "@/lib/auth/initials";

describe("profile initials", () => {
  it("uses first and last word initials", () => expect(getInitials("Ada Lovelace Byron")).toBe("AL"));
  it("trims spacing and safely handles a single name", () => {
    expect(getInitials("  grace   ")).toBe("G");
    expect(getInitials("  ")).toBe("U");
  });
});
