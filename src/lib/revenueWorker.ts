/** 큰 엑셀 파일을 화면이 멈추지 않게 뒤에서 읽는다. 파일은 어디로도 보내지 않는다. */
import * as XLSX from "xlsx";
import { parseRevenueTable, type RevenueParseResult } from "./revenueLedger";

const HEADER_SEARCH_ROWS = 15;

export type RevenueWorkerReply =
  { ok: true; result: RevenueParseResult } | { ok: false };

export function readRevenueWorkbook(buffer: ArrayBuffer): RevenueParseResult {
  const workbook = XLSX.read(buffer, { type: "array", dense: true });
  let fallback: unknown[][] = [];
  for (const name of workbook.SheetNames) {
    const table = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], {
      header: 1,
      raw: true,
      defval: null,
    });
    const hasHeader = table
      .slice(0, HEADER_SEARCH_ROWS)
      .some((row) =>
        row?.some((cell) => String(cell ?? "").trim() === "매출구분"),
      );
    if (hasHeader) return parseRevenueTable(table);
    if (!fallback.length) fallback = table;
  }
  return parseRevenueTable(fallback);
}

self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  let reply: RevenueWorkerReply;
  try {
    reply = { ok: true, result: readRevenueWorkbook(event.data) };
  } catch {
    reply = { ok: false };
  }
  self.postMessage(reply);
};
