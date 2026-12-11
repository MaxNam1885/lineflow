import { describe, expect, it } from "vitest";
import {
  buildSurveyRequestSheet,
  surveyRequestFileName,
} from "./surveyRequestSheet";
import type { Customer, Quote } from "../types";

const quote = {
  id: "q-1",
  quoteNumber: "Q-2026-900",
  customerId: "cust-1",
  productType: "전용회선",
  specification: "1G",
  circuitCount: 2,
  contractMonths: 36,
  parentAddress: "서울시 가상구 중심로 100 예시데이터센터",
  childAddress: "경기도 샘플시 연결로 200 예시캠퍼스",
  monthlyPrice: 1100000,
  monthlyCost: 200000,
  investmentCost: 3600000,
  memo: "사내 메모: 경쟁사 단가 확인",
} as Quote;
const customer = {
  id: "cust-1",
  name: "예시네트워크",
  contactName: "홍길동",
} as Customer;

const build = () =>
  buildSurveyRequestSheet({
    quote,
    customer,
    today: "2026-12-11",
    requester: "sample-user",
    department: "가상영업팀",
  });
/** A1 표기(예: "B9")로 칸 값을 읽는다 */
const cell = (rows: unknown[][], address: string) => {
  const column = address.charCodeAt(0) - 65;
  const row = Number(address.slice(1)) - 1;
  return rows[row]?.[column] ?? "";
};

describe("실사의뢰요청서 엑셀", () => {
  it("머리 부분에 제목, 의뢰일, 의뢰부서, 의뢰자를 넣는다", () => {
    const { rows } = build();
    expect(cell(rows, "B2")).toBe("도상실사의뢰 요청서");
    expect([cell(rows, "B3"), cell(rows, "C3")]).toEqual([
      "의뢰일",
      "2026-12-11",
    ]);
    expect([cell(rows, "B4"), cell(rows, "C4")]).toEqual([
      "의뢰부서",
      "가상영업팀",
    ]);
    expect([cell(rows, "B5"), cell(rows, "C5")]).toEqual([
      "의뢰자",
      "sample-user",
    ]);
  });

  it("8·9행에 회사 양식과 같은 자리의 항목 이름을 넣는다", () => {
    const { rows } = build();
    expect(
      ["A8", "B8", "D8", "J8", "P8"].map((address) => cell(rows, address)),
    ).toEqual([
      "연번",
      "사용자 정보",
      "설치 정보",
      "서비스 정보",
      "투자설계 및 도상검토 회신",
    ]);
    expect(
      "BCDEFGHIJKLPQRS".split("").map((column) => cell(rows, `${column}9`)),
    ).toEqual([
      "청약(의뢰)자",
      "실사용자",
      "상위국명",
      "상위국 주소",
      "담당자",
      "하위국명",
      "하위국 주소",
      "담당자",
      "서비스종류",
      "Bandwidth",
      "기술 기타 특이사항",
      "전송",
      "IP",
      "선로",
      "비고",
    ]);
  });

  it("10행에 견적의 고객사, 주소, 규격, 요건을 채운다", () => {
    const { rows } = build();
    expect(cell(rows, "A10")).toBe(1);
    expect(cell(rows, "B10")).toBe("예시네트워크");
    expect(cell(rows, "C10")).toBe("예시네트워크");
    expect(cell(rows, "E10")).toBe("서울시 가상구 중심로 100 예시데이터센터");
    expect(cell(rows, "F10")).toBe("홍길동");
    expect(cell(rows, "H10")).toBe("경기도 샘플시 연결로 200 예시캠퍼스");
    expect(cell(rows, "J10")).toBe("전용회선");
    expect(cell(rows, "K10")).toBe("1G");
    expect(cell(rows, "L10")).toBe("2회선 · 약정 36개월 · 견적번호 Q-2026-900");
  });

  it("기술팀이 채울 회신 칸은 비워 둔다", () => {
    const { rows } = build();
    expect(
      ["P10", "Q10", "R10", "S10"].map((address) => cell(rows, address)),
    ).toEqual(["", "", "", ""]);
  });

  it("사내 금액과 메모는 어디에도 넣지 않는다", () => {
    const text = JSON.stringify(build().rows);
    for (const secret of ["1100000", "200000", "3600000", "경쟁사"])
      expect(text).not.toContain(secret);
  });

  it("묶음 머리글을 합친다", () => {
    expect(build().merges).toEqual([
      "A8:A9",
      "B8:C8",
      "D8:I8",
      "J8:O8",
      "P8:S8",
    ]);
  });

  it("고객사가 없어도 만들고, 파일 이름에 쓸 수 없는 글자는 뺀다", () => {
    const { rows } = buildSurveyRequestSheet({
      quote,
      customer: undefined,
      today: "2026-12-11",
      requester: "",
      department: "",
    });
    expect(cell(rows, "B10")).toBe("");
    expect(surveyRequestFileName('예시/네트워크:"A"', quote)).toBe(
      "예시네트워크A_실사의뢰요청서_Q-2026-900.xlsx",
    );
  });
});
