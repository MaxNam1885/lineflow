/** 매출 엑셀 파일을 브라우저 안에서 읽는다. 파일은 어디로도 보내지 않는다. */
import type { RevenueParseResult } from "./revenueLedger";
import {
  REVENUE_FILE_HEADER,
  createSampleRevenueTable,
  type SampleContract,
} from "./revenueSample";
import type { RevenueWorkerReply } from "./revenueWorker";

/** 큰 파일도 화면이 멈추지 않게 뒤쪽 작업(Web Worker)에서 읽는다. */
export async function readRevenueFile(file: File): Promise<RevenueParseResult> {
  const buffer = await file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./revenueWorker.ts", import.meta.url), {
      type: "module",
    });
    const finish = (run: () => void) => {
      worker.terminate();
      run();
    };
    worker.onmessage = (event: MessageEvent<RevenueWorkerReply>) => {
      const reply = event.data;
      finish(() =>
        reply.ok
          ? resolve(reply.result)
          : reject(new Error("unreadable workbook")),
      );
    };
    worker.onerror = () => finish(() => reject(new Error("worker failed")));
    worker.postMessage(buffer, [buffer]);
  });
}

export async function downloadSampleRevenueFile(
  month: string,
  contracts: SampleContract[] = [],
) {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet(
    createSampleRevenueTable(month, contracts),
  );
  sheet["!cols"] = REVENUE_FILE_HEADER.map(() => ({ wch: 14 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Sheet1");
  XLSX.writeFile(workbook, `가상_매출파일_${month}.xlsx`);
}
