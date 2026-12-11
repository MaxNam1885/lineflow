/**
 * 견적의 세 금액(회선당 월 회선료, 회선당 월 원가, 일회성 투자비)을 다루는 규칙.
 *
 * 빈칸은 "아직 모름"이고 0은 "0원"이다. 저장 숫자는 그대로 두고, 입력했는지를 따로 적어 둔다.
 *
 * 단위
 *   월 회선료·월 원가: 회선 1개 기준. 합계를 낼 때 회선 수를 한 번 곱한다.
 *   투자비: 견적 전체에 한 번 드는 금액. 회선 수를 곱하지 않는다.
 */
import type { Quote, TechRequest } from "../types";

export type AmountKey = "monthlyPrice" | "monthlyCost" | "investmentCost";
export type Amounts = Record<AmountKey, number | null>;

export const AMOUNT_LABELS: Record<AmountKey, string> = {
  monthlyPrice: "회선당 월 회선료",
  monthlyCost: "회선당 월 원가",
  investmentCost: "일회성 투자비",
};

const feasibleReply = (request?: TechRequest) =>
  request?.status === "회신" && request.result !== "불가";

/**
 * 입력된 금액이면 숫자, 아직 모르면 null.
 * 입력 이력이 없는 예전 견적은 0이 아닌 값만 입력된 것으로 본다.
 * 다만 투자비 0원은 기술팀이 회신한 값이면 0원으로 본다.
 */
export function amountOf(
  quote: Quote,
  key: AmountKey,
  request?: TechRequest,
): number | null {
  const entered = quote.entered?.[key];
  if (entered === true) return quote[key];
  if (entered === false) return null;
  if (quote[key] !== 0) return quote[key];
  if (key === "investmentCost" && feasibleReply(request)) return 0;
  return null;
}

export function amountsOf(quote: Quote, request?: TechRequest): Amounts {
  return {
    monthlyPrice: amountOf(quote, "monthlyPrice", request),
    monthlyCost: amountOf(quote, "monthlyCost", request),
    investmentCost: amountOf(quote, "investmentCost", request),
  };
}

/** 금액을 견적에 넣는다. 빈칸(null)이면 저장된 숫자는 건드리지 않고 미입력으로만 적는다. */
export function withAmounts(quote: Quote, amounts: Partial<Amounts>): Quote {
  const next = { ...quote, entered: { ...quote.entered } };
  for (const key of Object.keys(amounts) as AmountKey[]) {
    const value = amounts[key];
    if (value === undefined) continue;
    if (value !== null) next[key] = value;
    next.entered[key] = value !== null;
  }
  return next;
}

export type CostBasis = "원가 미정" | "추정" | "기술팀 회신 반영" | "기존 값";

/** 이 견적의 수익률이 어떤 비용으로 계산됐는지 */
export function costBasis(
  quote: Quote,
  request?: TechRequest,
): { basis: CostBasis; missing: string[]; note: string } {
  const amounts = amountsOf(quote, request);
  const missing = (["monthlyCost", "investmentCost"] as const)
    .filter((key) => amounts[key] === null)
    .map((key) => AMOUNT_LABELS[key]);
  if (missing.length)
    return {
      basis: "원가 미정",
      missing,
      note: `${missing.join(", ")}이(가) 비어 있어 이익률을 계산하지 않았습니다.`,
    };
  const investment = `${(amounts.investmentCost ?? 0).toLocaleString("ko-KR")}원`;
  if (feasibleReply(request))
    return {
      basis: "기술팀 회신 반영",
      missing,
      note: `기술팀 회신 투자비 ${investment}${request?.repliedAt ? ` (${request.repliedAt} 회신)` : ""}을 반영했습니다.`,
    };
  // 입력 이력이 없는 예전 견적이 이미 고객에게 나갔으면, 그때 확인한 값으로 본다.
  const legacy =
    quote.entered?.monthlyCost === undefined &&
    quote.entered?.investmentCost === undefined;
  if (legacy && ["견적제출", "협상중", "수주", "실주"].includes(quote.status))
    return {
      basis: "기존 값",
      missing,
      note: `예전에 저장한 투자비 ${investment}으로 계산했습니다. 기술팀 회신 기록은 없습니다.`,
    };
  return {
    basis: "추정",
    missing,
    note: `기술팀 회신 전입니다. 직접 넣은 투자비 ${investment}으로 계산한 추정값입니다.`,
  };
}

export interface SimpleProfitInput extends Amounts {
  circuitCount: number;
  contractMonths: number;
  targetMargin: number;
}

/**
 * 간이 손익: 약정기간 합계로 매출 − (월 원가 + 투자비)만 본다.
 * 간접비·이자·감가상각을 넣는 공헌이익·투자수익률과는 다른 지표다.
 */
export function simpleProfit(input: SimpleProfitInput) {
  const { monthlyPrice, monthlyCost, investmentCost } = input;
  const validTerm =
    Number.isInteger(input.circuitCount) &&
    input.circuitCount >= 1 &&
    Number.isFinite(input.contractMonths) &&
    input.contractMonths >= 1;
  const revenue =
    validTerm && monthlyPrice !== null
      ? monthlyPrice * input.circuitCount * input.contractMonths
      : null;
  const costKnown = monthlyCost !== null && investmentCost !== null;
  const totalCost =
    validTerm && costKnown
      ? monthlyCost * input.circuitCount * input.contractMonths + investmentCost
      : null;
  const profit =
    revenue !== null && totalCost !== null ? revenue - totalCost : null;
  const margin =
    profit !== null && revenue !== null && revenue > 0
      ? Math.round((profit / revenue) * 1000) / 10
      : null;
  const marginText = !validTerm
    ? "계산 불가"
    : monthlyPrice === null
      ? "회선료 미정"
      : !costKnown
        ? "원가 미정"
        : margin === null
          ? "매출 0원"
          : `${margin}%`;

  // 투자비 회수: 한 달에 남는 돈으로 투자비를 몇 달 만에 메우는지
  let paybackMonths: number | null = null;
  let paybackText: string;
  if (investmentCost === null) paybackText = "투자비 미입력";
  else if (investmentCost === 0) {
    paybackMonths = 0;
    paybackText = "투자비 없음 (0원)";
  } else if (!validTerm || monthlyPrice === null || monthlyCost === null)
    paybackText = monthlyPrice === null ? "회선료 미정" : "원가 미정";
  else {
    const monthlyLeft = (monthlyPrice - monthlyCost) * input.circuitCount;
    if (monthlyLeft <= 0) paybackText = "회수 불가";
    else {
      paybackMonths = Math.ceil(investmentCost / monthlyLeft);
      paybackText =
        paybackMonths > input.contractMonths
          ? `${paybackMonths}개월 (약정 내 회수 불가)`
          : `${paybackMonths}개월`;
    }
  }
  return {
    revenue,
    totalCost,
    profit,
    margin,
    marginText,
    paybackMonths,
    paybackText,
    belowTarget: margin !== null && margin < input.targetMargin,
  };
}
