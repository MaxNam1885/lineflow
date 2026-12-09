import { describe, expect, it } from "vitest";
import { changeQuoteStatus, compareQuotes } from "./quoteManagement";
import { completeRenewal, summarizeContractRisk } from "./contractManagement";
import { buildSettlementPlan } from "./settlement";
import type { Circuit, Quote } from "../types";

const quote = (overrides: Partial<Quote> = {}): Quote => ({
  id: "q-1",
  quoteNumber: "Q-1",
  customerId: "c-1",
  productType: "전용회선",
  parentAddress: "A",
  childAddress: "B",
  specification: "1G",
  circuitCount: 1,
  contractMonths: 36,
  monthlyPrice: 1_000_000,
  monthlyCost: 600_000,
  investmentCost: 1_000_000,
  status: "견적요청",
  quoteDate: "2026-01-01",
  lastContactDate: "",
  nextFollowUpDate: "",
  memo: "",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  ...overrides,
});
const circuit = (overrides: Partial<Circuit> = {}): Circuit => ({
  id: "l-1",
  circuitNumber: "L-1",
  customerId: "c-1",
  productType: "전용회선",
  specification: "1G",
  parentAddress: "A",
  childAddress: "B",
  monthlyPrice: 1_000_000,
  monthlyCost: 700_000,
  contractStartDate: "2026-01-01",
  contractMonths: 12,
  contractEndDate: "2026-12-31",
  status: "사용중",
  memo: "",
  linkedQuoteId: "q-1",
  ...overrides,
});

describe("quote operations", () => {
  it("status change preserves a dated audit record and compares selected quotes", () => {
    const changed = changeQuoteStatus(
      quote(),
      "견적제출",
      "고객 제출",
      "담당자",
      "2026-02-01",
    );
    expect(changed.statusHistory).toEqual([
      {
        from: "견적요청",
        to: "견적제출",
        reason: "고객 제출",
        actor: "담당자",
        changedAt: "2026-02-01",
      },
    ]);
    const comparison = compareQuotes(
      [
        changed,
        quote({ id: "q-2", quoteNumber: "Q-2", monthlyPrice: 1_100_000 }),
      ],
      30,
    );
    expect(comparison[1].difference.expectedProfit).toBeGreaterThan(0);
  });
});

describe("contract operations", () => {
  it("keeps expired, 30-day, and 90-day risks separate and excludes terminated circuits", () => {
    const result = summarizeContractRisk(
      [
        circuit({ id: "expired", contractEndDate: "2026-01-31" }),
        circuit({ id: "d30", contractEndDate: "2026-03-02" }),
        circuit({ id: "d90", contractEndDate: "2026-05-01" }),
        circuit({ id: "ended", status: "해지", contractEndDate: "2026-02-01" }),
      ],
      "2026-02-01",
    );
    expect(result).toMatchObject({
      managed: 3,
      expired: 1,
      within30: 1,
      within90: 1,
      riskMrc: 3_000_000,
    });
  });
  it("preserves the previous contract when a renewal is completed", () => {
    const renewed = completeRenewal(
      circuit(),
      "2027-01-01",
      "2029-12-31",
      36,
      "2026-12-01",
    );
    expect(renewed.contractHistory).toEqual([
      {
        contractStartDate: "2026-01-01",
        contractEndDate: "2026-12-31",
        contractMonths: 12,
        completedAt: "2026-12-01",
      },
    ]);
    expect(renewed.renewalStatus).toBe("재약정 완료");
  });
});

describe("monthly settlement plan", () => {
  it("marks missing cost, loss-making, and out-of-contract circuits as needs-review", () => {
    const plan = buildSettlementPlan({
      circuits: [
        circuit({ id: "healthy" }),
        circuit({ id: "loss", monthlyCost: 1_100_000 }),
        circuit({ id: "missing", monthlyCost: undefined }),
        circuit({ id: "out", contractEndDate: "2026-01-31" }),
      ],
      quotes: [quote()],
      customers: [
        {
          id: "c-1",
          name: "고객",
          industry: "",
          memo: "",
          createdAt: "2026-01-01",
        },
      ],
      targetMonth: "2026-02",
    });
    expect(plan.summary).toMatchObject({
      eligibleCount: 2,
      needsReviewCount: 3,
      expectedRevenue: 2_000_000,
      expectedCost: 1_800_000,
    });
    expect(
      plan.rows.find((row) => row.circuitId === "loss")?.reasons,
    ).toContain("예상 원가가 예상 매출보다 높음");
  });
});
