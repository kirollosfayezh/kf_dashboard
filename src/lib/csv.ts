/**
 * A spreadsheet runs a cell as a formula when it starts with `=`, `+`, `-` or
 * `@` — and the cells in our exports are typed by strangers (a lead's name, a
 * company, a search term). `=HYPERLINK(...)` in a "name" would be live the
 * moment the export is opened. A leading apostrophe makes the cell plain text.
 *
 * Numbers and phone numbers (`+20 101 234 5678`, `-12.5`) are left alone: with
 * nothing but digits and punctuation there is no function to call.
 */
export function neutraliseFormula(value: string | number | undefined | null): string {
  if (typeof value === "number") return String(value);
  const text = String(value ?? "");
  if (!text) return text;
  const first = text[0];
  if (first === "=" || first === "@" || first === "\t" || first === "\r") return `'${text}`;
  if ((first === "+" || first === "-") && /[^\d\s().+-]/.test(text)) return `'${text}`;
  return text;
}

/** One CSV cell: formula-safe, always quoted, quotes doubled. */
export function csvCell(value: string | number | undefined | null): string {
  return `"${neutraliseFormula(value).replace(/"/g, '""')}"`;
}

/**
 * True for a path inside this dashboard (`/contacts/abc`). An address with a
 * scheme or a second slash (`//evil.example`, `/\evil.example`) leaves the
 * dashboard, so alert links that look like that are never followed.
 */
export function isInternalPath(link: unknown): link is string {
  if (typeof link !== "string" || !/^\/(?![/\\])/.test(link)) return false;
  // Browsers strip tabs and line breaks from an address, which can turn "/\t/evil" into "//evil".
  for (let i = 0; i < link.length; i++) if (link.charCodeAt(i) < 32) return false;
  return true;
}
