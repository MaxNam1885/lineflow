/** 견적 요청을 기술팀에 넘겨 투자비를 받아 오는 흐름. */
import type { Quote, TechReplyResult, TechRequest } from "../types";
import { addDays } from "./date";

const REPLY_DUE_DAYS = 3;

/** 같은 견적에 요청이 이미 있으면 만들지 않는다. */
export function createTechRequest(
  quote: Quote,
  existing: TechRequest[],
  today: string,
  id: string,
): TechRequest | null {
  if (existing.some((request) => request.quoteId === quote.id)) return null;
  return {
    id,
    quoteId: quote.id,
    requestedAt: today,
    dueDate: addDays(today, REPLY_DUE_DAYS),
    delivery: "미발송",
    status: "요청",
  };
}

export function buildTechRequestMail(
  quote: Quote,
  customerName: string,
  request: TechRequest,
) {
  return {
    subject: `[투자비 요청] ${customerName} ${quote.productType} ${quote.specification} ${quote.circuitCount}회선 (${quote.quoteNumber})`,
    body: [
      "아래 견적 요청 건의 구성 가능 여부와 투자비 검토를 요청드립니다.",
      "",
      `견적번호: ${quote.quoteNumber}`,
      `고객사: ${customerName}`,
      `상품: ${quote.productType}`,
      `규격: ${quote.specification}`,
      `회선 수: ${quote.circuitCount}회선`,
      `상위국: ${quote.parentAddress}`,
      `하위국: ${quote.childAddress}`,
      `약정기간: ${quote.contractMonths}개월`,
      `회신 희망일: ${request.dueDate}`,
      "",
      "회신 내용: 구성 가능 여부(가능/조건부가능/불가), 조건, 투자비",
    ].join("\n"),
  };
}

export interface TechReply {
  result: TechReplyResult;
  investmentCost: number;
  condition: string;
}

/** 가능·조건부가능이면 투자비를 견적에 넣는다. 불가면 견적 투자비는 건드리지 않는다. */
export function applyTechReply(
  quote: Quote,
  request: TechRequest,
  reply: TechReply,
  today: string,
): { quote: Quote; request: TechRequest } {
  const feasible = reply.result !== "불가";
  if (
    feasible &&
    (!Number.isFinite(reply.investmentCost) || reply.investmentCost < 0)
  )
    throw new RangeError("투자비는 0 이상의 숫자여야 합니다.");
  return {
    quote: feasible
      ? { ...quote, investmentCost: reply.investmentCost, updatedAt: today }
      : quote,
    request: {
      ...request,
      status: "회신",
      repliedAt: today,
      result: reply.result,
      investmentCost: feasible ? reply.investmentCost : undefined,
      condition: reply.condition.trim(),
    },
  };
}
