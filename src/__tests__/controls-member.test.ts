import { describe, expect, it } from "vitest";
import { profileSchema } from "@/lib/validations/profile";
import { getChapterColors } from "@/lib/utils/colors";

const parse = (fields: Record<string, unknown>) =>
  profileSchema.safeParse({ name: "Mia Member", ...fields });

describe("profile form", () => {
  it("refuses a name made of spaces", () => {
    expect(parse({ name: "     " }).success).toBe(false);
  });

  it("takes empty boxes, and only real years", () => {
    expect(parse({ gradYear: "", crossingDate: "", bio: "" }).success).toBe(true);
    expect(parse({ gradYear: "2024", crossingDate: "2020-03-15" }).success).toBe(true);
    expect(parse({ gradYear: "0000" }).success).toBe(false);
    expect(parse({ crossingDate: "0020-03-15" }).success).toBe(false);
    expect(parse({ crossingDate: "someday" }).success).toBe(false);
  });

  it("limits how long a field can be", () => {
    expect(parse({ major: "M".repeat(101) }).success).toBe(false);
  });
});

describe("chapter colors", () => {
  it("never puts a dark color behind whole pages", () => {
    expect(getChapterColors("#FFD700", "#111827").background).toBe("#f3f7f8");
    expect(getChapterColors("#1e40af", "#fff8e1").background).toBe("#fff8e1");
  });

  it("uses dark text on gold", () => {
    expect(getChapterColors("#DAA520").primaryText).toBe("#000000");
    expect(getChapterColors("#1e40af").primaryText).toBe("#FFFFFF");
  });
});
