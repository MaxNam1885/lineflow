/** 견적 요청을 기술팀에 넘겨 투자비를 받아 오는 흐름. */
import type {
  Customer,
  InvestmentBreakdown,
  Quote,
  TechReplyResult,
  TechRequest,
} from "../types";
import { addDays, getDaysRemaining } from "./date";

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
  /** 나눈 금액(breakdown)을 주면 그 합을 쓰고 이 값은 보지 않는다 */
  investmentCost: number;
  condition: string;
  breakdown?: InvestmentBreakdown;
  lineType?: TechRequest["lineType"];
}

/** 가능·조건부가능이면 투자비를 견적에 넣는다. 불가면 견적 투자비는 건드리지 않는다. */
export function applyTechReply(
  quote: Quote,
  request: TechRequest,
  reply: TechReply,
  today: string,
): { quote: Quote; request: TechRequest } {
  const feasible = reply.result !== "불가";
  const parts = feasible ? reply.breakdown : undefined;
  const amounts = parts
    ? [parts.transmission, parts.ip, parts.line]
    : [reply.investmentCost];
  if (
    feasible &&
    amounts.some((amount) => !Number.isFinite(amount) || amount < 0)
  )
    throw new RangeError("투자비는 0 이상의 숫자여야 합니다.");
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  return {
    quote: feasible
      ? {
          ...quote,
          investmentCost: total,
          // 회신으로 받은 투자비는 0원이어도 입력된 값이다.
          entered: { ...quote.entered, investmentCost: true },
          updatedAt: today,
        }
      : quote,
    request: {
      ...request,
      status: "회신",
      repliedAt: today,
      result: reply.result,
      investmentCost: feasible ? total : undefined,
      ...(parts ? { investmentBreakdown: parts } : {}),
      ...(feasible && reply.lineType ? { lineType: reply.lineType } : {}),
      condition: reply.condition.trim(),
    },
  };
}

export type TechRequestState = "회신 지연" | "회신 대기" | "회신 완료";
export interface TechRequestRow {
  request: TechRequest;
  quote: Quote;
  customerName: string;
  state: TechRequestState;
  /** 회신 희망일을 넘긴 날 수. 지연이 아니면 0 */
  daysOverdue: number;
}

const STATE_ORDER: TechRequestState[] = ["회신 지연", "회신 대기", "회신 완료"];

/** 요청 현황: 지연 → 대기 → 회신 순서. 견적이 지워진 요청은 보여 주지 않는다. */
export function listTechRequests(
  requests: TechRequest[],
  quotes: Quote[],
  customers: Customer[],
  today: string,
) {
  const rows: TechRequestRow[] = [];
  for (const request of requests) {
    const quote = quotes.find((item) => item.id === request.quoteId);
    if (!quote) continue;
    const overdue = request.status === "요청" && request.dueDate < today;
    rows.push({
      request,
      quote,
      customerName:
        customers.find((item) => item.id === quote.customerId)?.name ??
        "알 수 없음",
      state:
        request.status === "회신"
          ? "회신 완료"
          : overdue
            ? "회신 지연"
            : "회신 대기",
      daysOverdue: overdue ? -getDaysRemaining(request.dueDate, today) : 0,
    });
  }
  rows.sort(
    (a, b) =>
      STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) ||
      (a.state === "회신 완료"
        ? (b.request.repliedAt ?? "").localeCompare(a.request.repliedAt ?? "")
        : a.request.dueDate.localeCompare(b.request.dueDate)),
  );
  return {
    rows,
    counts: {
      waiting: rows.filter((row) => row.state === "회신 대기").length,
      overdue: rows.filter((row) => row.state === "회신 지연").length,
      replied: rows.filter((row) => row.state === "회신 완료").length,
    },
  };
}
