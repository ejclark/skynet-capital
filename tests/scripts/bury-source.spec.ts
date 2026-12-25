import { describe, expect, it } from "@rstest/core";
import {
  dropFromTwin,
  mask,
  unexport,
  usedOutside,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/bury/source.mjs";

// The text half of bury-exports.mjs. It has no parser, so WHEN a declaration is not the plain
// top-level shape Biome writes, it SHALL say why and change nothing.

const off = (text: string, name: string) => unexport(text, name).text;
const why = (text: string, name: string) => unexport(text, name).reason;

describe("mask — code only, same length", () => {
  it("blanks comments and literals, and keeps code inside a template", () => {
    const text =
      'const a = "LIMIT"; // LIMIT\nconst b = `x ${LIMIT} LIMIT`; /* LIMIT */\nconst c = /LIMIT/g;\n';
    const got = mask(text);
    expect(got).toHaveLength(text.length);
    expect(got.match(/LIMIT/g)).toHaveLength(1);
    expect(got.indexOf("LIMIT")).toBe(text.indexOf("${LIMIT}") + 2);
  });

  it("is not thrown by a quote in a regex, a slash in a class, or a nested template", () => {
    const text = "const r = /[/'\"]/;\nconst s = `a${b ? `c${d}` : '}'}e`;\nconst keep = 1;\n";
    expect(mask(text)).toContain("const keep = 1;");
    expect(mask(text)).not.toMatch(/[ace](?=[`$])/);
  });

  it("reads a division as a division", () => {
    expect(mask("const x = a / b; const y = c / d;")).toBe("const x = a / b; const y = c / d;");
  });
});

describe("unexport — every plain declaration", () => {
  it.each([
    ["const", "export const A = 1;\nuse(A);\n"],
    ["function", "export function A(): void {\n  go();\n}\nA();\n"],
    ["async function", "export async function A() {\n  await go();\n}\nA();\n"],
    ["class", "export class A {\n  x = 1;\n}\nnew A();\n"],
    ["interface", "export interface A {\n  x: number;\n}\nexport const f = (a: A) => a.x;\n"],
    ["type", "export type A = 1 | 2;\nexport const f = (a: A) => a;\n"],
    ["enum", "export enum A {\n  x,\n}\nuse(A.x);\n"],
  ])("takes export off a %s", (_kind, text) => {
    expect(off(text, "A")).toBe(text.replace("export ", ""));
  });

  it("takes it off every overload of a function", () => {
    const text =
      "export function A(x: string): string;\nexport function A(x: number): number;\nexport function A(x: never) {\n  return x;\n}\nA(1);\n";
    expect(off(text, "A")).not.toContain("export");
  });

  it("takes a name out of an export list, and the list when it was the last", () => {
    const text = "const A = 1;\nconst B = 2;\nuse(A);\nexport { A, B };\n";
    expect(off(text, "A")).toBe("const A = 1;\nconst B = 2;\nuse(A);\nexport { B };\n");
    expect(off("const A = 1;\nuse(A);\nexport { A };\n", "A")).toBe("const A = 1;\nuse(A);\n");
  });

  it("does not touch a longer name that starts the same", () => {
    const text = "export const AB = 1;\nexport const A = 2;\nuse(A);\n";
    expect(off(text, "A")).toBe("export const AB = 1;\nconst A = 2;\nuse(A);\n");
  });
});

describe("unexport — what it leaves", () => {
  it.each([
    ["nothing reads it", "export const A = 1;\n", "may be deletable"],
    [
      "only a comment or a string names it",
      'export const A = 1;\n// A\nuse("A");\n',
      "may be deletable",
    ],
    ["only itself reads it", "export function A(): void {\n  A();\n}\n", "may be deletable"],
    [
      "only a property shares its name",
      "export const A = 1;\nuse(x.A, { A: 2 });\n",
      "may be deletable",
    ],
    [
      "a value and a type share the name",
      "export const A = 1;\nexport type A = 1;\nuse(A);\n",
      "more than once",
    ],
    ["another symbol shares the line", "export const A = 1, B = 2;\nuse(A);\n", "shares its line"],
    ["a re-export", 'export { A } from "./a";\n', "not a plain export"],
    ["an alias", "const x = 1;\nuse(x);\nexport { x as A };\n", "not a plain export"],
    ["a destructured export", "export const { A } = make();\nuse(A);\n", "not a plain export"],
    [
      "a comment says it is meant",
      "/** Exported for the CLI. */\nexport const A = 1;\nuse(A);\n",
      "is meant",
    ],
  ])("%s", (_case, text, reason) => {
    expect(why(text, "A")).toContain(reason);
  });

  it("reads a use in a ternary, a spread and a shorthand", () => {
    for (const use of ["x ? A : 1", "[...A]", "{ A }"])
      expect(usedOutside(mask(`use(${use});`), "A", [])).toBe(true);
  });
});

describe("dropFromTwin — a script's declarations", () => {
  const twin =
    "/** The role. */\nexport const ROLE: string;\n\n/** The note. */\nexport const NOTE: string;\nexport function f(\n  x: number,\n): string;\nexport function g(): void;\n";

  it("removes the declaration with its own comment and leaves the next one's", () => {
    expect(dropFromTwin(twin, "ROLE").text).toBe(twin.slice(twin.indexOf("/** The note")));
  });

  it("removes a declaration that spans lines", () => {
    expect(dropFromTwin(twin, "f").text).toBe(twin.replace(/export function f[^;]*;\n/, ""));
  });

  it("changes nothing when the twin never had it, and refuses while the twin reads it", () => {
    expect(dropFromTwin(twin, "other").text).toBe(twin);
    expect(dropFromTwin("export type A = 1;\nexport const b: A;\n", "A").reason).toContain(
      "still reads",
    );
  });
});
