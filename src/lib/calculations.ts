export interface ProfitInput {
  monthlyPrice: number;
  monthlyCost: number;
  circuitCount: number;
  investmentCost: number;
  contractMonths: number;
  targetMargin: number;
}
export interface ProfitResult {
  totalRevenue: number;
  totalCost: number;
  expectedProfit: number;
  profitMargin: number | null;
  paybackMonths: number | null;
  paybackWarning: string | null;
  targetMonthlyPrice: number;
  breakEvenMonthlyPrice: number;
}

export function calculateProfit(input: ProfitInput): ProfitResult {
  const {
    monthlyPrice,
    monthlyCost,
    circuitCount,
    investmentCost,
    contractMonths,
    targetMargin,
  } = input;
  // 월 회선료·원가는 회선 1개 기준, 투자비는 견적 전체 기준입니다.
  const totalRevenue = monthlyPrice * circuitCount * contractMonths;
  const totalCost =
    monthlyCost * circuitCount * contractMonths + investmentCost;
  const expectedProfit = totalRevenue - totalCost;
  const profitMargin =
    totalRevenue === 0
      ? null
      : Math.round((expectedProfit / totalRevenue) * 1000) / 10;
  const monthlyGrossProfit = (monthlyPrice - monthlyCost) * circuitCount;
  const paybackMonths =
    monthlyGrossProfit <= 0
      ? null
      : Math.ceil(investmentCost / monthlyGrossProfit);
  const paybackWarning =
    paybackMonths === null
      ? "회수 불가"
      : paybackMonths > contractMonths
        ? "약정기간 내 회수 불가"
        : null;
  const minimumPrice = (margin: number) => {
    const denominator = circuitCount * contractMonths * (1 - margin / 100);
    return denominator <= 0 ? 0 : Math.ceil(totalCost / denominator);
  };
  return {
    totalRevenue,
    totalCost,
    expectedProfit,
    profitMargin,
    paybackMonths,
    paybackWarning,
    targetMonthlyPrice: minimumPrice(targetMargin),
    breakEvenMonthlyPrice: minimumPrice(0),
  };
}

export function getProfitTone(
  profitMargin: number | null,
  targetMargin: number,
) {
  if (profitMargin === null || profitMargin < 0) return "negative";
  if (profitMargin < targetMargin) return "warning";
  return "positive";
}

export function compareContractMonths(
  input: Omit<ProfitInput, "contractMonths">,
) {
  return [12, 24, 36, 48, 60].map((contractMonths) => ({
    contractMonths,
    ...calculateProfit({ ...input, contractMonths }),
  }));
}
