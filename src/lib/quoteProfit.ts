/** 견적 한 건을 수익률 계산기(profitModel)의 조건으로 바꾼다. 계산 자체는 profitModel 이 한다. */
import type { Quote, TechRequest } from "../types";
import {
  calculateProfitModel,
  type ProfitModelInput,
  type ProfitModelResult,
  type ProfitRates,
} from "./profitModel";
import { amountsOf, costBasis, type CostBasis } from "./quoteCosts";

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
  // 비어 있는 금액은 0으로 넣는다. 비어 있는지는 quoteProfitView 가 먼저 걸러 낸다.
  const amounts = amountsOf(quote, request);
  const investment = amounts.investmentCost ?? 0;
  // 나눈 금액은 회신 합계가 지금 견적 투자비와 같을 때만 쓴다(회신 뒤 투자비를 고쳤을 수 있다).
  const useParts =
    parts && parts.transmission + parts.ip + parts.line === investment;
  return {
    monthlyFee: amounts.monthlyPrice ?? 0,
    circuitCount: quote.circuitCount,
    lineInvestment: useParts ? parts.line : investment,
    equipmentInvestment: useParts ? parts.transmission + parts.ip : 0,
    lineType: request?.lineType ?? "포설",
    // 월 원가는 회선 1개 기준이라 회선 수와 12개월을 곱해 연 합계로 만든다.
    annualLeaseCost: (amounts.monthlyCost ?? 0) * quote.circuitCount * 12,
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

export interface ProfitFlag {
  text: string;
  tone: "red" | "orange" | "gray";
}

export interface QuoteProfitView {
  /** 이 견적이 고른 약정기간 */
  termMonths: number;
  /** 약정기간 매출. 회선료가 비어 있으면 null. */
  revenue: number | null;
  basis: CostBasis | "회선료 미정";
  note: string;
  /** 약정기간 기준 수익률 계산 결과. 금액이 비어 있으면 null. */
  result: ProfitModelResult | null;
  /** 목록과 상세에 함께 보여 줄 판단 표시 */
  flags: ProfitFlag[];
}

/**
 * 견적 한 건의 수익성 판단. 목록과 상세가 같은 함수를 써서 같은 숫자를 보여 준다.
 * 목표 이익률은 공헌이익1 비율(약정기간 합계)과 비교한다.
 */
export function quoteProfitView(
  quote: Quote,
  request: TechRequest | undefined,
  rates: ProfitRates,
  targetMargin: number,
): QuoteProfitView {
  const termMonths = quote.contractMonths;
  const amounts = amountsOf(quote, request);
  const validCount =
    Number.isInteger(quote.circuitCount) && quote.circuitCount >= 1;
  if (amounts.monthlyPrice === null || !validCount)
    return {
      termMonths,
      revenue: null,
      basis: "회선료 미정",
      note: "회선당 월 회선료가 비어 있습니다.",
      result: null,
      flags: [{ text: "회선료 미정", tone: "gray" }],
    };
  const revenue = amounts.monthlyPrice * quote.circuitCount * termMonths;
  const basis = costBasis(quote, request);
  if (basis.basis === "원가 미정")
    return {
      termMonths,
      revenue,
      basis: basis.basis,
      note: basis.note,
      result: null,
      flags: [{ text: "원가 미정", tone: "orange" }],
    };
  const result = calculateProfitModel(
    {
      ...quoteProfitInput(quote, request),
      contractYears: quoteTermYears(quote),
    },
    rates,
  );
  const flags: ProfitFlag[] = [];
  if (basis.basis === "추정") flags.push({ text: "추정", tone: "orange" });
  if (result.contract.contribution1Rate * 100 < targetMargin)
    flags.push({ text: "목표 이익률 미달", tone: "orange" });
  if (result.totalInvestment > 0) {
    if (result.paybackMonths === null)
      flags.push({ text: "회수 불가", tone: "red" });
    else if (result.paybackMonths > termMonths)
      flags.push({ text: "약정 내 회수 불가", tone: "red" });
  }
  return {
    termMonths,
    revenue,
    basis: basis.basis,
    note: basis.note,
    result,
    flags,
  };
}

/** 투자회수기간을 읽을 수 있는 말로. 투자비 0원과 회수 불가를 구분한다. */
export function paybackText(result: ProfitModelResult, termMonths: number) {
  if (result.totalInvestment <= 0) return "투자비 없음 (0원)";
  if (result.paybackMonths === null) return "회수 불가";
  return result.paybackMonths > termMonths
    ? `${result.paybackMonths}개월 (약정 내 회수 불가)`
    : `${result.paybackMonths}개월`;
}
