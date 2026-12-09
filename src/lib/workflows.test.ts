import { describe, expect, it } from "vitest";
import { createCircuitFromWonQuote, createRenewalQuote } from "./workflows";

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
