import { readFileSync } from "node:fs";
import { brandColors, radii } from "@greekdash/shared/brand";
import { findListed } from "@greekdash/shared/roster";

const css = readFileSync("src/app/globals.css", "utf8");
const block = (selector: string) => css.slice(css.indexOf(`\n${selector} {`)).split("}")[0];
const cssName = (name: string) => `--${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

describe("The site and the phone app look the same", () => {
  it.each(["light", "dark"] as const)("uses the same %s colors", (scheme: "light" | "dark") => {
    const variables = block({ light: ":root", dark: ".dark" }[scheme]);
    for (const [name, color] of Object.entries(brandColors[scheme])) {
      expect(variables).toContain(`${cssName(name)}: ${color};`);
    }
  });

  it("uses the same corners", () => {
    const base = Number(block(":root").match(/--radius: ([\d.]+)rem/)![1]) * 16;
    expect(radii).toMatchObject({ field: base - 2, tabs: base, card: base + 4 });
    expect(readFileSync("src/components/ui/button.tsx", "utf8")).toContain(`rounded-none rounded-bl-[${radii.button}px]`);
  });
});

describe("Finding someone on the member list", () => {
  const listed = [
    { id: "1", name: "No email", contactEmail: null },
    { id: "2", name: "Jo", contactEmail: "jo@example.com" },
  ];

  it("goes by email, whatever the capitals", () => {
    expect(findListed(listed, "Jo@Example.com")?.id).toBe("2");
  });

  it("never matches two people without an email", () => {
    expect(findListed(listed, null)).toBeUndefined();
  });
});
