/**
 * 견적 한 건이 여섯 단계 중 어디에 있고, 다음에 누가 언제까지 무엇을 해야 하는지.
 * 목록과 상세 화면이 같은 답을 쓰도록 한 곳에 둔다.
 */
import type { Quote, TechRequest } from "../types";
import { getDaysRemaining } from "./date";

export const STAGE_LABELS = [
  "고객 요청",
  "기술팀에 투자비 요청 보내기",
  "투자비 회신 받기",
  "수익률 보고 금액 정하기",
  "고객 견적서",
  "고객 답변",
] as const;

/** 기한 상태. 기한이 필요 없는 단계(지금 내가 하면 되는 일)는 null. */
export type DueState = "기한 초과" | "오늘" | "예정" | "기한 미지정" | null;

export interface QuoteStage {
  /** 지금 할 단계(0부터). 수주로 다 끝났으면 6, 실주·보류로 멈췄으면 -1. */
  current: number;
  /** 목록에 보여 줄 한마디 */
  label: string;
  /** 다음에 할 일 */
  action: string;
  /** 내가 할 일이 아니라 상대(기술팀·고객)를 기다리는 중인지 */
  waiting: boolean;
  /** 기한이 지났는지 */
  late: boolean;
  /** 다음 조치일: 기술팀 회신기한 또는 고객에게 다시 연락할 날 */
  dueDate: string;
  dueState: DueState;
  /** 보류했지만 다시 연락할 날이 되어 챙겨야 하는 건인지 */
  followUp: boolean;
}

function dueStateOf(dueDate: string, today: string): DueState {
  if (!dueDate) return "기한 미지정";
  const left = getDaysRemaining(dueDate, today);
  return left < 0 ? "기한 초과" : left === 0 ? "오늘" : "예정";
}

export function quoteStage(
  quote: Quote,
  request: TechRequest | undefined,
  today: string,
): QuoteStage {
  const stage = (
    current: number,
    label: string,
    action: string,
    extra: Partial<QuoteStage> = {},
  ): QuoteStage => ({
    current,
    label,
    action,
    waiting: false,
    late: false,
    dueDate: "",
    dueState: null,
    followUp: false,
    ...extra,
  });
  /** 날짜를 기다리는 단계: 기한이 지났는지, 오늘인지에 따라 한마디를 바꾼다. */
  const dated = (
    current: number,
    dueDate: string,
    words: { wait: string; today: string; late: (days: number) => string },
    action: string,
    extra: Partial<QuoteStage> = {},
  ) => {
    const dueState = dueStateOf(dueDate, today);
    const overdue = dueDate ? -getDaysRemaining(dueDate, today) : 0;
    return stage(
      current,
      dueState === "기한 초과"
        ? words.late(overdue)
        : dueState === "오늘"
          ? words.today
          : words.wait,
      action,
      {
        waiting: true,
        late: dueState === "기한 초과",
        dueDate,
        dueState,
        ...extra,
      },
    );
  };

  if (quote.status === "실주") return stage(-1, "실주", "끝난 견적");
  if (quote.status === "보류") {
    // 보류는 다시 연락할 날(다음 연락일)을 기준으로 챙긴다.
    const dueDate = quote.nextFollowUpDate;
    const dueState = dueStateOf(dueDate, today);
    const followUp = dueState === "오늘" || dueState === "기한 초과";
    return stage(
      -1,
      followUp ? "보류 · 다시 연락할 날" : "보류",
      followUp ? "보류 건 다시 연락" : "보류 중",
      { dueDate, dueState, late: dueState === "기한 초과", followUp },
    );
  }
  if (quote.status === "수주") return stage(6, "수주", "끝난 견적");
  if (quote.status === "견적제출" || quote.status === "협상중")
    return dated(
      5,
      quote.nextFollowUpDate,
      {
        wait: "고객 답변 대기",
        today: "오늘 고객 연락",
        late: (days) => `고객 연락 ${days}일 지남`,
      },
      "고객에게 연락",
    );
  if (request?.status === "회신")
    return quote.priceDecidedAt && request.result !== "불가"
      ? stage(4, "견적서 보내기", "견적서 확정·발송")
      : stage(3, "금액 정하기", "수익률 보고 금액 정하기");
  if (request?.delivery === "메일 창")
    return dated(
      2,
      request.dueDate,
      {
        wait: "기술팀 회신 대기",
        today: "기술팀 회신 대기 (오늘 기한)",
        late: (days) => `기술팀 회신 ${days}일 지연`,
      },
      "기술팀 회신 확인",
    );
  return stage(1, "투자비 요청 보내기", "기술팀에 투자비 요청 보내기");
}
