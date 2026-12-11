/** 견적 한 건을 수익률 계산기(profitModel)의 조건으로 바꾼다. 계산 자체는 profitModel 이 한다. */
import type { Quote, TechRequest } from "../types";
import type { ProfitModelInput } from "./profitModel";

const BASE_TERMS = [1, 3, 5];

/**
 * 기술팀 회신의 선로 금액은 선로 투자비로, 전송·IP 금액은 장비 투자비로 넣는다.
 * 나눈 금액이 없으면(회신 전이거나 예전 회신) 견적 투자비 전체를 선로 투자비로 본다.
 * 견적의 월 원가는 회선당 임차료로 본다. 수익률 계산기의 "견적 불러오기"와 같은 규칙이다.
 */
export function quoteProfitInput(
  quote: Quote,
  request?: TechRequest,
): Omit<ProfitModelInput, "contractYears"> {
  const parts = request?.investmentBreakdown;
  return {
    monthlyFee: quote.monthlyPrice,
    circuitCount: quote.circuitCount,
    lineInvestment: parts ? parts.line : quote.investmentCost,
    equipmentInvestment: parts ? parts.transmission + parts.ip : 0,
    lineType: request?.lineType ?? "포설",
    annualLeaseCost: quote.monthlyCost * quote.circuitCount * 12,
    newBuildKm: 0,
    poleCount: 0,
    annualInterconnect: 0,
    annualCommission: 0,
    annualOther: 0,
  };
}

/** 견적의 약정기간(년). 계산기가 받는 1~9년 안에 둔다. */
export function quoteTermYears(quote: Quote) {
  return Math.min(9, Math.max(1, Math.round(quote.contractMonths / 12)));
}

/** 나란히 비교할 약정기간: 1·3·5년에 이 견적의 약정기간을 더한다. */
export function compareTerms(quote: Quote) {
  return [...new Set([...BASE_TERMS, quoteTermYears(quote)])].sort(
    (a, b) => a - b,
  );
}
