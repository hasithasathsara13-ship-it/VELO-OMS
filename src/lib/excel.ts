import * as XLSX from "xlsx";

export function downloadExcelSheet(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number | boolean | null | undefined>[]
) {
  const safeRows = rows.length > 0 ? rows : [{ Message: "No records found for selected range" }];
  const ws = XLSX.utils.json_to_sheet(safeRows);

  // Auto-size columns nicely
  const keys = Object.keys(safeRows[0]);
  ws["!cols"] = keys.map((k) => ({
    wch: Math.max(k.length + 4, ...safeRows.slice(0, 50).map((r) => String(r[k] ?? "").length + 2), 12),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}
