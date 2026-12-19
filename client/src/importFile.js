import { parseCsv, importTable, TEMPLATES } from "../../lib/csv.js";

const MAX_BYTES = 5 * 1024 * 1024;

// Reads a CSV or XLSX file in the browser (nothing is uploaded anywhere) and returns the importer result.
export async function importFile(file, kind) {
  if (file.size > MAX_BYTES) return { fatal: "File is larger than 5 MB. Export a smaller date range.", records: [], warnings: [], skipped: [] };
  const name = file.name.toLowerCase();
  let table;
  try {
    if (name.endsWith(".xlsx")) {
      const { readSheet } = await import("read-excel-file/browser");
      table = await readSheet(file);
    } else if (name.endsWith(".xls")) {
      return { fatal: "Old .xls files are not supported. Save as .xlsx or .csv and try again.", records: [], warnings: [], skipped: [] };
    } else {
      table = parseCsv(await file.text());
    }
  } catch (e) {
    return { fatal: `Could not read this file (${e.message || "unknown error"}).`, records: [], warnings: [], skipped: [] };
  }
  return importTable(table, kind);
}

export function downloadTemplate(kind) {
  const url = URL.createObjectURL(new Blob([TEMPLATES[kind]], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${kind}-template.csv` });
  a.click(); URL.revokeObjectURL(url);
}
