import { describe, expect, it } from "vitest";
import {
  calculateProfitModel,
  type ProfitModelInput,
  type ProfitRates,
} from "./profitModel";

// 테스트용 기준값. 실제 회사 수치가 아니다.
const rates: ProfitRates = {
  indirectRates: [0.03, 0.02, 0.01, 0.02, 0.01, 0.01], // 합계 10%
  interestRate: 0.05,
  obstaclePerKm: 100_000,
  removalPerCircuit: 300_000,
  polePerUnit: 10_000,
};

const base: ProfitModelInput = {
  monthlyFee: 1_000_000,
  circuitCount: 2,
  contractYears: 3,
  lineInvestment: 30_000_000,
  equipmentInvestment: 6_000_000,
  lineType: "포설",
  annualLeaseCost: 2_400_000,
  newBuildKm: 0,
  poleCount: 0,
  annualInterconnect: 0,
  annualCommission: 0,
  annualOther: 0,
};

describe("수익률 계산 (회사 계산기 방식)", () => {
  it("3년 약정: 연도별 값이 손 계산과 같다", () => {
    const { years } = calculateProfitModel(base, rates);
    expect(years).toHaveLength(10);
    expect(years[0]).toMatchObject({
      year: 1,
      revenue: 24_000_000,
      depreciation: 12_000_000,
      directCost: 14_400_000,
      indirectCost: 2_400_000,
      contribution1: 9_600_000,
      contribution2: 7_200_000,
      residualInvestment: 36_000_000,
      interest: 1_800_000,
      investmentProfit: 5_400_000,
      cashFlow: 17_400_000,
      cumulative: -18_600_000,
    });
    expect(years[1]).toMatchObject({
      residualInvestment: 16_800_000,
      interest: 840_000,
      investmentProfit: 6_360_000,
      cashFlow: 18_360_000,
      cumulative: -240_000,
    });
    // 약정 마지막 해에만 철거비(회선당)가 들어간다.
    expect(years[2]).toMatchObject({
      residualInvestment: 0,
      interest: 0,
      directCost: 15_000_000,
      contribution1: 9_000_000,
      contribution2: 6_600_000,
      cashFlow: 18_600_000,
      cumulative: 18_360_000,
    });
    // 약정이 끝난 뒤에는 감가상각과 철거비가 없다.
    expect(years[3]).toMatchObject({
      depreciation: 0,
      directCost: 2_400_000,
      contribution1: 21_600_000,
      contribution2: 19_200_000,
      cashFlow: 19_200_000,
    });
  });

  it("3년 약정: 약정기간 합계와 비율", () => {
    const { contract } = calculateProfitModel(base, rates);
    expect(contract).toMatchObject({
      revenue: 72_000_000,
      directCost: 43_800_000,
      indirectCost: 7_200_000,
      contribution1: 28_200_000,
      contribution2: 21_000_000,
      interest: 2_640_000,
      investmentProfit: 18_360_000,
    });
    expect(contract.contribution1Rate).toBeCloseTo(28.2 / 72, 10);
    expect(contract.contribution2Rate).toBeCloseTo(21 / 72, 10);
    expect(contract.investmentProfitRate).toBeCloseTo(18.36 / 72, 10);
  });

  it("투자회수기간: 누적수지가 0을 넘는 달까지 센다", () => {
    // 2년 말 누적 -240,000, 3년차 월 현금흐름 1,550,000 → 25개월째에 회수
    expect(calculateProfitModel(base, rates).paybackMonths).toBe(25);
  });

  it("계산기가 보는 9년 안에 회수하지 못하면 회수불가(null)", () => {
    const result = calculateProfitModel(
      { ...base, monthlyFee: 100_000, circuitCount: 1 },
      rates,
    );
    expect(result.paybackMonths).toBeNull();
  });

  it("임차 방식(코어임차·회선임차)은 철거비가 없다", () => {
    const result = calculateProfitModel(
      { ...base, lineType: "회선임차" },
      rates,
    );
    expect(result.years[2].directCost).toBe(14_400_000);
    expect(result.removalCost).toBe(0);
  });

  it("구축 거리와 전주 본수는 단가를 곱해 해마다 직접비에 더한다", () => {
    const result = calculateProfitModel(
      { ...base, newBuildKm: 2.5, poleCount: 12 },
      rates,
    );
    // 250,000 + 120,000
    expect(result.years[0].directCost).toBe(14_400_000 + 370_000);
  });

  it("약정 1년·3년·5년을 바꾸면 감가상각과 합계가 따라 바뀐다", () => {
    const one = calculateProfitModel({ ...base, contractYears: 1 }, rates);
    expect(one.years[0].depreciation).toBe(36_000_000);
    expect(one.years[0].directCost).toBe(36_000_000 + 2_400_000 + 600_000);
    expect(one.contract.revenue).toBe(24_000_000);
    const five = calculateProfitModel({ ...base, contractYears: 5 }, rates);
    expect(five.years[0].depreciation).toBe(7_200_000);
    expect(five.contract.revenue).toBe(120_000_000);
  });

  it("매출이 0이면 비율은 0이고 계산이 깨지지 않는다", () => {
    const result = calculateProfitModel({ ...base, monthlyFee: 0 }, rates);
    expect(result.contract.contribution1Rate).toBe(0);
    expect(result.contract.contribution2Rate).toBe(0);
    expect(Number.isFinite(result.contract.investmentProfit)).toBe(true);
  });

  it("투자비가 없으면 회수기간은 0개월", () => {
    const result = calculateProfitModel(
      { ...base, lineInvestment: 0, equipmentInvestment: 0 },
      rates,
    );
    expect(result.totalInvestment).toBe(0);
    expect(result.paybackMonths).toBe(0);
  });

  it("회선 수나 약정이 1보다 작으면 RangeError", () => {
    expect(() =>
      calculateProfitModel({ ...base, circuitCount: 0 }, rates),
    ).toThrow(RangeError);
    expect(() =>
      calculateProfitModel({ ...base, contractYears: 0 }, rates),
    ).toThrow(RangeError);
    expect(() =>
      calculateProfitModel({ ...base, contractYears: 10 }, rates),
    ).toThrow(RangeError);
  });
});
