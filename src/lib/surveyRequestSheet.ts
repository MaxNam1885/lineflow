/**
 * 실사의뢰요청서(도상실사의뢰 요청서) 엑셀.
 * 견적에 적힌 고객사·주소·규격을 회사 양식과 같은 자리에 채워, 영업기획센터에 그대로 보낼 수 있게 한다.
 *
 * - 양식의 자리(행·열)와 항목 이름만 따른다. 회사 로고나 서식은 넣지 않는다.
 * - 오른쪽 회신 칸(전송·IP·선로·비고)은 기술팀이 채우도록 비워 둔다.
 * - 사내 금액(회선료·원가·투자비)과 메모는 넣지 않는다.
 * - 파일은 브라우저 안에서 만들고 어디로도 보내지 않는다.
 */
import type { Customer, Quote } from "../types";

export interface SurveyRequestInput {
  quote: Quote;
  customer: Customer | undefined;
  /** 의뢰일 (YYYY-MM-DD) */
  today: string;
  /** 의뢰자 */
  requester: string;
  /** 의뢰부서 */
  department: string;
}

/** A~S 열 */
const WIDTH = 19;
const COLUMN = (letter: string) => letter.charCodeAt(0) - 65;
/** 열 너비(글자 수) */
const WIDTHS: Record<string, number> = {
  A: 6,
  B: 18,
  C: 18,
  D: 14,
  E: 36,
  F: 10,
  G: 14,
  H: 36,
  I: 10,
  J: 14,
  K: 12,
  L: 34,
  P: 14,
  Q: 14,
  R: 14,
  S: 20,
};

export function buildSurveyRequestSheet(input: SurveyRequestInput) {
  const { quote, customer } = input;
  const rows: unknown[][] = Array.from({ length: 10 }, () =>
    Array.from({ length: WIDTH }, () => ""),
  );
  const put = (address: string, value: unknown) => {
    rows[Number(address.slice(1)) - 1][COLUMN(address[0])] = value;
  };
  put("B2", "도상실사의뢰 요청서");
  put("B3", "의뢰일");
  put("C3", input.today);
  put("B4", "의뢰부서");
  put("C4", input.department);
  put("B5", "의뢰자");
  put("C5", input.requester);

  put("A8", "연번");
  put("B8", "사용자 정보");
  put("D8", "설치 정보");
  put("J8", "서비스 정보");
  put("P8", "투자설계 및 도상검토 회신");
  const headers: Record<string, string> = {
    B: "청약(의뢰)자",
    C: "실사용자",
    D: "상위국명",
    E: "상위국 주소",
    F: "담당자",
    G: "하위국명",
    H: "하위국 주소",
    I: "담당자",
    J: "서비스종류",
    K: "Bandwidth",
    L: "기술 기타 특이사항",
    P: "전송",
    Q: "IP",
    R: "선로",
    S: "비고",
  };
  for (const [letter, label] of Object.entries(headers))
    put(`${letter}9`, label);

  const name = customer?.name ?? "";
  // 여러 구간 요청이면 구간마다 한 줄, 아니면 견적 한 줄.
  const lines = quote.rfp?.segments.length
    ? quote.rfp.segments
        .filter((segment) => segment.status !== "NO BID")
        .map((segment) => ({
          aEnd: segment.aEnd,
          zEnd: segment.zEnd,
          service: segment.service,
          bandwidth: segment.bandwidth || `${segment.quantity} ${segment.unit}`,
          note: `${segment.name} · ${segment.quantity} ${segment.unit} · 견적번호 ${quote.quoteNumber}`,
        }))
    : [
        {
          aEnd: quote.parentAddress,
          zEnd: quote.childAddress,
          service: quote.productType as string,
          bandwidth: quote.specification,
          note: `${quote.circuitCount}회선 · 약정 ${quote.contractMonths}개월 · 견적번호 ${quote.quoteNumber}`,
        },
      ];
  lines.forEach((line, index) => {
    const row = 10 + index;
    while (rows.length < row)
      rows.push(Array.from({ length: WIDTH }, () => ""));
    put(`A${row}`, index + 1);
    put(`B${row}`, name);
    put(`C${row}`, name);
    put(`E${row}`, line.aEnd);
    put(`F${row}`, customer?.contactName ?? "");
    put(`H${row}`, line.zEnd);
    put(`I${row}`, customer?.contactName ?? "");
    put(`J${row}`, line.service);
    put(`K${row}`, line.bandwidth);
    put(`L${row}`, line.note);
  });
  return {
    sheetName: "실사의뢰요청서",
    rows,
    merges: ["A8:A9", "B8:C8", "D8:I8", "J8:O8", "P8:S8"],
    columnWidths: Array.from(
      { length: WIDTH },
      (_, index) => WIDTHS[String.fromCharCode(65 + index)] ?? 8,
    ),
  };
}

export function surveyRequestFileName(customerName: string, quote: Quote) {
  const safe = customerName.replace(/[\\/:*?"<>|\s]/g, "");
  return `${safe || "고객사"}_실사의뢰요청서_${quote.quoteNumber}.xlsx`;
}

/** 엑셀 파일로 내려받는다. 엑셀 도구는 누를 때만 불러온다. */
export async function downloadSurveyRequest(input: SurveyRequestInput) {
  const XLSX = await import("xlsx");
  const built = buildSurveyRequestSheet(input);
  const sheet = XLSX.utils.aoa_to_sheet(built.rows);
  sheet["!merges"] = built.merges.map((range) =>
    XLSX.utils.decode_range(range),
  );
  sheet["!cols"] = built.columnWidths.map((wch) => ({ wch }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, built.sheetName);
  XLSX.writeFile(
    workbook,
    surveyRequestFileName(input.customer?.name ?? "", input.quote),
  );
}
