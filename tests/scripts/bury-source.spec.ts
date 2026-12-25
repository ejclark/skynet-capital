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

describe("unexport — a name the file uses for something else too", () => {
  // Un-exporting a symbol nothing reads leaves an unused local, which fails the job's lint: one such
  // file would stop every clean-up until a person looked.
  it.each([
    ["a parameter", "function f(A: number) {\n  return A + 1;\n}\n"],
    ["an arrow's parameter", "const f = (x: number, A = 2) => A + x;\n"],
    ["a parameter taken from an object", "const f = ({ x, A }: P): number => A + x;\n"],
    ["a renamed one", "const f = ({ x: A }: P) => A;\n"],
    ["a local", "function f() {\n  const A = 2;\n  return A;\n}\n"],
    ["a local from an object", "function f() {\n  const { x = 1, A } = g();\n  return A;\n}\n"],
    ["a loop's name", "for (const [k, A] of all) use(k, A);\n"],
    ["a caught error", "try {\n  go();\n} catch (A) {\n  log(A);\n}\n"],
    ["a method", "const api = {\n  A(x) {\n    return x;\n  },\n};\n"],
    ["a method's signature", "interface P {\n  A(x: number): void;\n}\n"],
    ["a class field", "class C {\n  A = 1;\n}\n"],
    ["a type parameter", "type F<A> = (x: A) => A[];\n"],
    ["a mapped key", "type F = { [A in K]: G<A> };\n"],
  ])("leaves it: %s", (_case, rest) => {
    expect(why(`export const A = 1;\n${rest}`, "A")).toContain("same name");
    expect(why(`const A = 1;\n${rest}export { A };\n`, "A")).toContain("same name");
  });

  it("does not take a JSX attribute for a use", () => {
    expect(why("export const A = 1;\nconst x = <P A={2} />;\n", "A")).toContain("may be deletable");
  });

  it.each([
    ["a call's argument", "if (f(A)) {\n  go();\n}\n"],
    ["a condition", "while (A) {\n  go();\n}\n"],
    ["a loop over it", "for (const x of A) {\n  go(x);\n}\n"],
    ["a type of a parameter", "const f = (x: A, { y }: { y: A }): A => g<A>(x, y);\n"],
    ["a list or an object holding it", "const f = () => ({ A, x: [A] });\nconst g = [1, A];\n"],
    ["a default", "function f(x = A) {\n  return x;\n}\n"],
    ["a call on a line of its own", "function f() {\n  g();\n  A(1);\n}\n"],
    ["a computed key", "const { [A]: x, ...rest } = y;\n"],
    ["a ternary", "const f = x ? g(A) : { y: 1 };\n"],
  ])("still takes it: %s", (_case, rest) => {
    expect(why(`export const A = 1;\n${rest}`, "A")).toBeUndefined();
  });

  it("takes an imported name off a list when the file reads it, and only then", () => {
    const text = 'import { A, B } from "./a";\nuse(A);\nexport { A };\n';
    expect(off(text, "A")).toBe('import { A, B } from "./a";\nuse(A);\n');
    expect(why(text.replace("use(A);", "go();"), "A")).toContain("may be deletable");
  });

  it("knows a let set again from a class field", () => {
    expect(why("export let A = 1;\nfunction f() {\n  g();\n  A = 2;\n}\n", "A")).toBeUndefined();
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
