/** 견적 한 건이 다섯 단계 중 어디에 있는지. 목록과 상세 화면이 같은 답을 쓰도록 한 곳에 둔다. */
import type { Quote, TechRequest } from "../types";
import { getDaysRemaining } from "./date";

export const STAGE_LABELS = [
  "고객 요청",
  "기술팀에 투자비 요청 보내기",
  "투자비 회신 받기",
  "수익률 보고 금액 정하기",
  "고객 답변",
] as const;

export interface QuoteStage {
  /** 지금 할 단계(0부터). 수주로 다 끝났으면 5, 실주·보류로 멈췄으면 -1. */
  current: number;
  /** 목록에 보여 줄 한마디 */
  label: string;
  /** 내가 할 일이 아니라 상대(기술팀·고객)를 기다리는 중인지 */
  waiting: boolean;
  late: boolean;
}

export function quoteStage(
  quote: Quote,
  request: TechRequest | undefined,
  today: string,
): QuoteStage {
  const stage = (current: number, label: string, waiting = false) => ({
    current,
    label,
    waiting,
    late: false,
  });
  if (quote.status === "실주" || quote.status === "보류")
    return stage(-1, quote.status);
  if (quote.status === "수주") return stage(5, "수주");
  if (quote.status === "견적제출" || quote.status === "협상중")
    return stage(4, "고객 답변 대기", true);
  if (request?.status === "회신") return stage(3, "금액 정하기");
  if (request?.delivery === "메일 창") {
    const overdue = -getDaysRemaining(request.dueDate, today);
    return overdue > 0
      ? { ...stage(2, `기술팀 회신 ${overdue}일 지연`, true), late: true }
      : stage(2, "기술팀 회신 대기", true);
  }
  return stage(1, "투자비 요청 보내기");
}
