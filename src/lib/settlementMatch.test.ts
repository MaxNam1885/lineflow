import { describe, expect, it } from "vitest";
import { circuitKey, matchSettlement } from "./settlementMatch";
import type { RevenueLine } from "./revenueLedger";
import type { Circuit, Quote, QuoteDocument } from "../types";

const line = (extra: Partial<RevenueLine>): RevenueLine => ({
  month: "2026-12",
  division: "",
  department: "",
  team: "",
  owner: "담당자A",
  customer: "가상넷솔루션",
  kind: "전용회선",
  customerSegment: "",
  payerNumber: "",
  circuitNumber: "A-0001",
  amount: 700000,
  circuitClass: "일반",
  serviceGroup: "일반 회선",
  parentSite: "",
  childSite: "",
  specification: "1G",
  leaseType: "임차망",
  leaseCost: 200000,
  margin: 500000,
  negativeMargin: false,
  issues: [],
  ...extra,
});
const circuit = (extra: Partial<Circuit>): Circuit => ({
  id: "c-1",
  circuitNumber: "A-0001",
  customerId: "cust-1",
  productType: "전용회선",
  specification: "1G",
  parentAddress: "",
  childAddress: "",
  monthlyPrice: 700000,
  monthlyCost: 200000,
  contractStartDate: "2026-01-01",
  contractEndDate: "2028-12-31",
  status: "사용중",
  memo: "",
  ...extra,
});
const run = (
  lines: RevenueLine[],
  circuits: Circuit[],
  quotes: Quote[] = [],
  documents: QuoteDocument[] = [],
) => matchSettlement(lines, circuits, quotes, documents, "2026-12");

describe("정산 행을 계약과 잇기", () => {
  it("회선번호가 같으면 매칭하고 실제와 기준의 차이를 낸다", () => {
    const [row] = run(
      [line({ amount: 650000, leaseCost: 230000 })],
      [circuit({})],
    ).rows;
    expect(row.state).toBe("매칭됨");
    expect(row.baseline).toMatchObject({
      monthlyPrice: 700000,
      monthlyCost: 200000,
    });
    // 실제 매출 − 기준 월 요금, 실제 임차비 − 기준 월 비용
    expect(row.revenueDiff).toBe(-50000);
    expect(row.costDiff).toBe(30000);
  });

  it("2회선 견적이면 견적 합계가 아니라 그 회선의 월 단가와 비교한다", () => {
    const quote = {
      id: "q-1",
      quoteNumber: "Q-2026-900",
      circuitCount: 2,
      monthlyPrice: 700000,
      monthlyCost: 200000,
      investmentCost: 9000000,
    } as Quote;
    const [row] = run(
      [line({})],
      [
        circuit({ linkedQuoteId: "q-1", quoteLineNo: 1 }),
        circuit({
          id: "c-2",
          circuitNumber: "A-0002",
          linkedQuoteId: "q-1",
          quoteLineNo: 2,
        }),
      ],
      [quote],
    ).rows;
    expect(row.baseline?.monthlyPrice).toBe(700000);
    expect(row.revenueDiff).toBe(0);
  });

  it("계약에 견적서 버전이 적혀 있으면 그 버전의 월 요금을 기준으로 쓴다", () => {
    const document = {
      id: "q-1-v2",
      quoteId: "q-1",
      version: 2,
      monthlyPrice: 680000,
    } as QuoteDocument;
    const [row] = run(
      [line({ amount: 680000 })],
      [
        circuit({
          monthlyPrice: 700000,
          linkedQuoteId: "q-1",
          quoteDocumentVersion: 2,
        }),
      ],
      [],
      [document],
    ).rows;
    expect(row.baseline?.monthlyPrice).toBe(680000);
    expect(row.baseline?.source).toContain("견적서 v2");
    expect(row.revenueDiff).toBe(0);
  });

  it("앞뒤 공백은 같은 번호로 보고, 앞의 0 은 다른 번호로 본다", () => {
    expect(circuitKey("  A-0001 ")).toBe("A-0001");
    expect(circuitKey("00123")).not.toBe(circuitKey("123"));
    const result = run(
      [line({ circuitNumber: " A-0001  " }), line({ circuitNumber: "00123" })],
      [circuit({}), circuit({ id: "c-2", circuitNumber: "123" })],
    );
    expect(result.rows.map((row) => row.state)).toEqual(["매칭됨", "미매칭"]);
  });

  it("계약이 없으면 미매칭이고 이유를 알려 준다", () => {
    const [row] = run([line({ circuitNumber: "Z-9999" })], [circuit({})]).rows;
    expect(row.state).toBe("미매칭");
    expect(row.reason).toContain("등록된 계약이 없습니다");
    expect(row.revenueDiff).toBeNull();
  });

  it("같은 번호의 계약이 여럿이면 고르지 않고 확인 필요로 둔다", () => {
    const [row] = run([line({})], [circuit({}), circuit({ id: "c-2" })]).rows;
    expect(row.state).toBe("확인 필요");
    expect(row.candidates.map((c) => c.id)).toEqual(["c-1", "c-2"]);
    expect(row.circuit).toBeUndefined();
    expect(row.reason).toContain("2건");
  });

  it("번호가 미정인 계약은 번호가 빈 정산 행과 잇지 않는다", () => {
    const [row] = run(
      [line({ circuitNumber: "" })],
      [circuit({ circuitNumber: "" })],
    ).rows;
    expect(row.state).toBe("확인 필요");
    expect(row.reason).toContain("회선번호가 비어");
  });

  it("같은 번호가 파일에 여러 번 나와도 행을 지우지 않고 합계로 비교한다", () => {
    const result = run(
      [
        line({ amount: 400000, leaseCost: 120000 }),
        line({ amount: 300000, leaseCost: 80000 }),
      ],
      [circuit({})],
    );
    expect(result.rows).toHaveLength(2);
    expect(result.rows.map((row) => row.line.amount)).toEqual([400000, 300000]);
    expect(result.rows[0].sameNumberRows).toBe(2);
    expect(result.rows[0].groupAmount).toBe(700000);
    expect(result.rows[0].revenueDiff).toBe(0);
    expect(result.rows[0].costDiff).toBe(0);
    expect(result.rows[0].reason).toContain("2행");
  });

  it("기준 월 요금이나 원가가 없으면 무엇이 빠졌는지 알려 준다", () => {
    const [row] = run(
      [line({})],
      [circuit({ monthlyPrice: 0, monthlyCost: undefined })],
    ).rows;
    expect(row.state).toBe("매칭됨");
    expect(row.baseline?.missing).toEqual(["기준 월 요금", "기준 월 원가"]);
    expect(row.revenueDiff).toBeNull();
    expect(row.costDiff).toBeNull();
  });

  it("실제 매출이 기준의 1.1배면 VAT 포함 금액일 수 있다고 알린다", () => {
    const [row] = run([line({ amount: 770000 })], [circuit({})]).rows;
    expect(row.vatSuspected).toBe(true);
    expect(row.revenueDiff).toBe(70000);
  });

  it("고른 정산월의 행만 보고, 상태별 건수를 센다", () => {
    const result = run(
      [
        line({}),
        line({ circuitNumber: "Z-1" }),
        line({ month: "2026-11", circuitNumber: "A-0001" }),
      ],
      [circuit({})],
    );
    expect(result.rows).toHaveLength(2);
    expect(result.counts).toEqual({ 매칭됨: 1, 미매칭: 1, "확인 필요": 0 });
    expect(result.months).toEqual(["2026-12", "2026-11"]);
  });

  it("해지한 계약에 매출이 잡히면 확인 필요로 둔다", () => {
    const [row] = run([line({})], [circuit({ status: "해지" })]).rows;
    expect(row.state).toBe("확인 필요");
    expect(row.reason).toContain("해지");
  });
});
