import { describe, expect, it } from "vitest";
import {
  createCircuitFromWonQuote,
  createCircuitsFromWonQuote,
  createRenewalQuote,
} from "./workflows";

const quote = {
  id: "q-1",
  quoteNumber: "Q-2026-001",
  customerId: "c-1",
  productType: "전용회선" as const,
  parentAddress: "상위국",
  childAddress: "하위국",
  specification: "1G",
  circuitCount: 1,
  contractMonths: 36,
  monthlyPrice: 1000000,
  monthlyCost: 500000,
  investmentCost: 0,
  status: "수주" as const,
  quoteDate: "2026-01-01",
  lastContactDate: "",
  nextFollowUpDate: "",
  memo: "",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
};
const circuit = {
  id: "l-1",
  circuitNumber: "L-2026-001",
  customerId: "c-1",
  productType: "전용회선" as const,
  specification: "1G",
  parentAddress: "상위국",
  childAddress: "하위국",
  monthlyPrice: 1000000,
  contractStartDate: "2025-01-01",
  contractEndDate: "2026-11-20",
  status: "사용중" as const,
  memo: "",
};

describe("renewal workflows", () => {
  it("만료 임박 회선은 연결 회선 id를 가진 재약정 견적을 만든다", () => {
    expect(
      createRenewalQuote(circuit, "Q-2026-002", "2026-11-05").linkedCircuitId,
    ).toBe("l-1");
  });
  it("수주 견적은 연결 견적 id를 가진 회선을 만든다", () => {
    const created = createCircuitFromWonQuote(
      quote,
      "L-2026-002",
      "2026-11-05",
    );

    expect(created.linkedQuoteId).toBe("q-1");
    expect(created.contractMonths).toBe(36);
    expect(created.contractEndDate).toBe("2029-11-04");
  });
});

describe("다회선 수주 견적의 회선 전환", () => {
  it("회선 수만큼 회선을 만들고 각 회선을 견적에 연결한다", () => {
    const created = createCircuitsFromWonQuote(
      { ...quote, circuitCount: 3 },
      ["L-2026-001", "L-2026-002"],
      "2026-11-05",
    );

    expect(created).toHaveLength(3);
    expect(created.every((item) => item.linkedQuoteId === "q-1")).toBe(true);
    expect(created.reduce((sum, item) => sum + item.monthlyPrice, 0)).toBe(
      3000000,
    );
    expect(new Set(created.map((item) => item.id)).size).toBe(3);
  });
  it("기존 회선번호와 겹치지 않는 연속 번호를 부여한다", () => {
    const created = createCircuitsFromWonQuote(
      { ...quote, circuitCount: 2 },
      ["L-2026-001", "L-2026-007", "L-2025-099"],
      "2026-11-05",
    );

    expect(created.map((item) => item.circuitNumber)).toEqual([
      "L-2026-008",
      "L-2026-009",
    ]);
  });
  it("회선 수가 1이면 회선 1건만 만든다", () => {
    const created = createCircuitsFromWonQuote(quote, [], "2026-11-05");

    expect(created).toHaveLength(1);
    expect(created[0].circuitNumber).toBe("L-2026-001");
    expect(created[0].contractEndDate).toBe("2029-11-04");
  });
});
