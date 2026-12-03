import { describe, expect, it } from "vitest";
import { csvCell, isInternalPath, neutraliseFormula } from "./csv";

describe("neutraliseFormula", () => {
  it("makes anything a spreadsheet would run into plain text", () => {
    for (const cell of ['=HYPERLINK("https://evil.example","Open")', "=1+1", "@SUM(A1:A9)", "+cmd|' /C calc'!A0", "-2+3+cmd|x", "\t=1+1", "\r=1+1"]) {
      expect(neutraliseFormula(cell)).toBe(`'${cell}`);
    }
  });

  it("leaves ordinary text, numbers and phone numbers exactly as they are", () => {
    for (const cell of ["Ahmed", "a@example.com", "+201012345678", "+20 (101) 234-5678", "-12.5", "2026-12-03", "", "Q&A = fun"]) {
      expect(neutraliseFormula(cell)).toBe(cell);
    }
    expect(neutraliseFormula(-5)).toBe("-5");
    expect(neutraliseFormula(undefined)).toBe("");
  });
});

describe("csvCell", () => {
  it("quotes every cell and doubles the quotes inside it", () => {
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("=A1")).toBe(`"'=A1"`);
    expect(csvCell(7)).toBe('"7"');
  });
});

describe("isInternalPath", () => {
  it("accepts dashboard paths only", () => {
    for (const ok of ["/", "/inbox", "/contacts/abc?tab=notes", "/security"]) expect(isInternalPath(ok)).toBe(true);
    for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "inbox", "", null, undefined, 5, "/a\nb"]) {
      expect(isInternalPath(bad)).toBe(false);
    }
  });
});
