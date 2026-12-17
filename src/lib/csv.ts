/** Rows as CSV. Text that a spreadsheet would run as a formula is escaped. */
export function csv(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value);
          const safe =
            typeof value === "string" && /^[=+\-@\t\r]/.test(text)
              ? "'" + text
              : text;
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(","),
    )
    .join("\r\n");
}
