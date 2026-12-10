/**
 * 전용회선 수익률 계산. 영업에서 쓰는 수익률 계산 엑셀과 같은 순서로 계산한다.
 *
 *   매출 − 직접비 = 공헌이익1
 *   공헌이익1 − 간접비 = 공헌이익2
 *   공헌이익2 − 지급이자 = 투자수익
 *   투자수익 + 감가상각 = 현금흐름 → 누적수지 → 투자회수기간
 *
 * 단가와 배부율은 회사마다 다른 내부 기준이라 코드에 넣지 않고 ProfitRates 로 받는다.
 */

export const LINE_TYPES = ["포설", "가공", "코어임차", "회선임차"] as const;
export type LineType = (typeof LINE_TYPES)[number];

/** 계산기가 펼쳐 보는 햇수와, 회수기간을 찾는 햇수 */
const YEARS = 10;
const PAYBACK_YEARS = 9;

export interface ProfitRates {
  /** 간접비 배부율 6가지(매출 대비): 용역수수료, 수선비, 수도광열비, 인건비, 임차료, 일반경비 */
  indirectRates: number[];
  /** 지급이자율(투자비 잔존가액 대비, 연) */
  interestRate: number;
  /** 지장이설비: 신규 구축 km당 연 금액 */
  obstaclePerKm: number;
  /** 철거비: 회선당 금액(약정 마지막 해 1회) */
  removalPerCircuit: number;
  /** 전주사용료: 전주 1본당 연 금액 */
  polePerUnit: number;
}

export const INDIRECT_LABELS = [
  "용역수수료",
  "수선비",
  "수도광열비",
  "인건비",
  "임차료",
  "일반경비",
] as const;

export interface ProfitModelInput {
  /** 회선당 월 이용료 */
  monthlyFee: number;
  circuitCount: number;
  /** 약정기간(년), 1~9 */
  contractYears: number;
  /** 감가년수. 비우면 약정기간과 같게 둔다. */
  depreciationYears?: number;
  /** 선로 투자비 */
  lineInvestment: number;
  /** 장비 투자비 */
  equipmentInvestment: number;
  lineType: LineType;
  /** 회선임차료(연) */
  annualLeaseCost: number;
  /** 신규 구축 거리(km) */
  newBuildKm: number;
  /** 전주 본수 */
  poleCount: number;
  /** 연동비(연) */
  annualInterconnect: number;
  /** 판매수수료(연) */
  annualCommission: number;
  /** 기타 비용(연) */
  annualOther: number;
}

export interface ProfitYear {
  year: number;
  revenue: number;
  depreciation: number;
  directCost: number;
  indirectCost: number;
  contribution1: number;
  contribution2: number;
  /** 그해 초 투자비 잔존가액 */
  residualInvestment: number;
  interest: number;
  investmentProfit: number;
  cashFlow: number;
  /** 누적수지: −투자비에서 시작해 현금흐름을 더해 간다 */
  cumulative: number;
}

export interface ProfitTotals {
  revenue: number;
  directCost: number;
  indirectCost: number;
  contribution1: number;
  contribution1Rate: number;
  contribution2: number;
  contribution2Rate: number;
  interest: number;
  investmentProfit: number;
  investmentProfitRate: number;
}

export interface ProfitModelResult {
  totalInvestment: number;
  /** 약정 마지막 해에 한 번 드는 철거비 */
  removalCost: number;
  years: ProfitYear[];
  /** 약정기간 합계 */
  contract: ProfitTotals;
  /** 투자회수기간(개월). 계산기가 보는 기간 안에 회수하지 못하면 null. */
  paybackMonths: number | null;
}

const ratio = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

export function calculateProfitModel(
  input: ProfitModelInput,
  rates: ProfitRates,
): ProfitModelResult {
  if (!Number.isInteger(input.circuitCount) || input.circuitCount < 1)
    throw new RangeError("회선 수는 1 이상의 정수여야 합니다.");
  if (
    !Number.isInteger(input.contractYears) ||
    input.contractYears < 1 ||
    input.contractYears > PAYBACK_YEARS
  )
    throw new RangeError(`약정기간은 1~${PAYBACK_YEARS}년이어야 합니다.`);

  const annualRevenue = input.monthlyFee * input.circuitCount * 12;
  const totalInvestment = input.lineInvestment + input.equipmentInvestment;
  const depreciationYears = input.depreciationYears ?? input.contractYears;
  const annualDepreciation = totalInvestment / depreciationYears;
  // 철거비는 직접 깐 선로(포설·가공)에만 든다.
  const removalCost =
    input.lineType === "포설" || input.lineType === "가공"
      ? input.circuitCount * rates.removalPerCircuit
      : 0;
  const everyYearDirect =
    input.annualLeaseCost +
    input.newBuildKm * rates.obstaclePerKm +
    input.poleCount * rates.polePerUnit +
    input.annualInterconnect +
    input.annualCommission +
    input.annualOther;
  const indirectCost =
    annualRevenue * rates.indirectRates.reduce((sum, rate) => sum + rate, 0);

  const years: ProfitYear[] = [];
  let residual = totalInvestment;
  let cumulative = -totalInvestment;
  for (let year = 1; year <= YEARS; year += 1) {
    const depreciation = input.contractYears >= year ? annualDepreciation : 0;
    const directCost =
      depreciation +
      everyYearDirect +
      (input.contractYears === year ? removalCost : 0);
    const contribution1 = annualRevenue - directCost;
    const contribution2 = contribution1 - indirectCost;
    const interest = residual * rates.interestRate;
    const investmentProfit = contribution2 - interest;
    const cashFlow = investmentProfit + depreciation;
    cumulative += cashFlow;
    years.push({
      year,
      revenue: annualRevenue,
      depreciation,
      directCost,
      indirectCost,
      contribution1,
      contribution2,
      residualInvestment: residual,
      interest,
      investmentProfit,
      cashFlow,
      cumulative,
    });
    // 다음 해 잔존가액. 원본 엑셀은 4년차부터 공헌이익1을 기준으로 줄인다. 결과를 맞추려고 그대로 따른다.
    const reduction =
      (year <= 3 ? contribution2 : contribution1) + depreciation;
    residual = residual - cashFlow > 0 ? residual - reduction : 0;
  }

  const term = years.slice(0, input.contractYears);
  const sum = (pick: (year: ProfitYear) => number) =>
    term.reduce((total, year) => total + pick(year), 0);
  const revenue = sum((y) => y.revenue);
  const directCost = sum((y) => y.directCost);
  const indirectTotal = sum((y) => y.indirectCost);
  const interest = sum((y) => y.interest);
  const contribution1 = revenue - directCost;
  const contribution2 = contribution1 - indirectTotal;
  const investmentProfit = contribution2 - interest;

  return {
    totalInvestment,
    removalCost,
    years,
    contract: {
      revenue,
      directCost,
      indirectCost: indirectTotal,
      contribution1,
      contribution1Rate: ratio(contribution1, revenue),
      contribution2,
      contribution2Rate: ratio(contribution2, revenue),
      interest,
      investmentProfit,
      investmentProfitRate: ratio(investmentProfit, revenue),
    },
    paybackMonths: findPaybackMonths(totalInvestment, years),
  };
}

/** 누적수지가 0 이하인 해를 지나, 다음 해 월 현금흐름으로 0을 넘기는 달을 찾는다. */
function findPaybackMonths(
  totalInvestment: number,
  years: ProfitYear[],
): number | null {
  if (totalInvestment <= 0) return 0;
  let fullYears = 0;
  while (fullYears < PAYBACK_YEARS && years[fullYears].cumulative <= 0)
    fullYears += 1;
  if (fullYears >= PAYBACK_YEARS) return null;
  const start =
    fullYears === 0 ? -totalInvestment : years[fullYears - 1].cumulative;
  const monthly = years[fullYears].cashFlow / 12;
  for (let month = 1; month <= 11; month += 1)
    if (start + monthly * month > 0) return fullYears * 12 + month;
  return fullYears * 12 + 12;
}
