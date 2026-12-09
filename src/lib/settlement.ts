import type { Circuit, Customer, Quote } from "../types";

export type SettlementRow = {
  circuitId: string;
  customerId: string;
  customerName: string;
  circuitNumber: string;
  productType: string;
  status: Circuit["status"];
  expectedRevenue: number | null;
  expectedCost: number | null;
  expectedMargin: number | null;
  expectedMarginRate: number | null;
  reasons: string[];
  eligible: boolean;
};

function isInContractMonth(circuit: Circuit, targetMonth: string) {
  const start = circuit.activationDate || circuit.contractStartDate;
  const end = circuit.contractEndDate;
  if (!start || !end) return false;
  return start.slice(0, 7) <= targetMonth && targetMonth <= end.slice(0, 7);
}

export function buildSettlementPlan({
  circuits,
  quotes,
  customers,
  targetMonth,
}: {
  circuits: Circuit[];
  quotes: Quote[];
  customers: Customer[];
  targetMonth: string;
}) {
  const customerName = (id: string) =>
    customers.find((customer) => customer.id === id)?.name ?? "알 수 없음";
  const rows: SettlementRow[] = circuits
    .filter((circuit) => circuit.status === "사용중")
    .map((circuit) => {
      const reasons: string[] = [];
      const inContract = isInContractMonth(circuit, targetMonth);
      const quote = circuit.linkedQuoteId
        ? quotes.find((item) => item.id === circuit.linkedQuoteId)
        : undefined;
      if (!circuit.monthlyPrice) reasons.push("월 회선료 누락");
      if (circuit.monthlyCost === undefined || circuit.monthlyCost === null)
        reasons.push("월 원가 누락");
      if (!circuit.contractStartDate || !circuit.contractEndDate)
        reasons.push("계약기간 미확정");
      else if (!inContract) reasons.push("계약기간과 대상 월 불일치");
      if (
        quote &&
        (quote.monthlyPrice !== circuit.monthlyPrice ||
          quote.specification !== circuit.specification)
      )
        reasons.push("견적 조건과 실제 회선 조건 상이");
      const eligible =
        inContract &&
        circuit.monthlyPrice > 0 &&
        circuit.monthlyCost !== undefined &&
        circuit.monthlyCost !== null;
      const expectedRevenue = eligible ? circuit.monthlyPrice : null;
      const expectedCost = eligible ? (circuit.monthlyCost ?? null) : null;
      const expectedMargin =
        expectedRevenue !== null && expectedCost !== null
          ? expectedRevenue - expectedCost
          : null;
      if (expectedMargin !== null && expectedMargin < 0)
        reasons.push("예상 원가가 예상 매출보다 높음");
      return {
        circuitId: circuit.id,
        customerId: circuit.customerId,
        customerName: customerName(circuit.customerId),
        circuitNumber: circuit.circuitNumber,
        productType: circuit.productType,
        status: circuit.status,
        expectedRevenue,
        expectedCost,
        expectedMargin,
        expectedMarginRate:
          expectedMargin === null || !expectedRevenue
            ? null
            : Math.round((expectedMargin / expectedRevenue) * 1000) / 10,
        reasons,
        eligible,
      };
    });
  const eligibleRows = rows.filter((row) => row.eligible);
  const expectedRevenue = eligibleRows.reduce(
    (sum, row) => sum + (row.expectedRevenue ?? 0),
    0,
  );
  const expectedCost = eligibleRows.reduce(
    (sum, row) => sum + (row.expectedCost ?? 0),
    0,
  );
  const expectedMargin = expectedRevenue - expectedCost;
  return {
    rows,
    summary: {
      eligibleCount: eligibleRows.length,
      needsReviewCount: rows.filter((row) => row.reasons.length > 0).length,
      expectedRevenue,
      expectedCost,
      expectedMargin,
      averageMarginRate: expectedRevenue
        ? Math.round((expectedMargin / expectedRevenue) * 1000) / 10
        : null,
    },
  };
}
