import { describe, expect, it } from "vitest";
import { calculateProfit } from "./calculations";

describe("calculateProfit", () => {
  it("예시 A의 총매출, 총원가, 이익과 목표 단가를 계산한다", () => {
    const result = calculateProfit({
      monthlyPrice: 1_000_000,
      monthlyCost: 600_000,
      circuitCount: 2,
      investmentCost: 5_000_000,
      contractMonths: 36,
      targetMargin: 30,
    });
    expect(result.totalRevenue).toBe(72_000_000);
    expect(result.totalCost).toBe(48_200_000);
    expect(result.expectedProfit).toBe(23_800_000);
    expect(result.profitMargin).toBe(33.1);
    expect(result.paybackMonths).toBe(7);
    expect(result.breakEvenMonthlyPrice).toBe(669_445);
    expect(result.targetMonthlyPrice).toBe(956_350);
  });

  it("예시 B의 적자와 약정기간 내 회수 불가를 계산한다", () => {
    const result = calculateProfit({
      monthlyPrice: 400_000,
      monthlyCost: 300_000,
      circuitCount: 1,
      investmentCost: 8_000_000,
      contractMonths: 24,
      targetMargin: 30,
    });
    expect(result.totalRevenue).toBe(9_600_000);
    expect(result.totalCost).toBe(15_200_000);
    expect(result.expectedProfit).toBe(-5_600_000);
    expect(result.profitMargin).toBe(-58.3);
    expect(result.paybackMonths).toBe(80);
    expect(result.paybackWarning).toBe("약정기간 내 회수 불가");
  });
});
