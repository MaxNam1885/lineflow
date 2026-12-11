/**
 * 기술팀(영업기획센터) 회신 글에서 결과와 투자비를 읽는다.
 * 정해진 표현만 찾는 규칙 방식이다. 브라우저 안에서만 돌고 글을 어디로도 보내지 않는다.
 * 못 찾은 항목은 채우지 않고 알려 준다. 저장은 사람이 확인한 뒤에 한다.
 */
import type {
  InvestmentBreakdown,
  TechReplyResult,
  TechRequest,
} from "../types";

export const TECH_REPLY_EXAMPLE = [
  "요청하신 구간 검토 결과 회신드립니다.",
  "",
  "구성 가능 여부: 가능",
  "선로구분: 가공",
  "전송 투자비: 4,000,000원",
  "IP 투자비: 2,000,000원",
  "선로 투자비: 30,000,000원",
].join("\n");

export interface ParsedTechReply {
  result?: TechReplyResult;
  breakdown: Partial<InvestmentBreakdown>;
  lineType?: NonNullable<TechRequest["lineType"]>;
  /** 글에서 못 찾은 항목 이름 */
  missing: string[];
}

const UNITS: Record<string, number> = {
  억: 100_000_000,
  천만: 10_000_000,
  백만: 1_000_000,
  만: 10_000,
};
/** 금액으로 볼 숫자: 단위가 붙었거나, 쉼표로 끊었거나, 네 자리 이상 */
const AMOUNT =
  "(\\d+(?:\\.\\d+)?)\\s*(억|천만|백만|만)|(\\d{1,3}(?:,\\d{3})+|\\d{4,})";

function amountAfter(text: string, keyword: string): number | undefined {
  // 같은 줄에서 키워드 뒤 가장 가까운 금액. "선로구분"의 선로는 건너뛴다.
  const match = new RegExp(
    `${keyword}(?!구분)[^\\n]{0,20}?(?:${AMOUNT})`,
    "i",
  ).exec(text);
  if (!match) return undefined;
  if (match[2]) return Math.round(Number(match[1]) * UNITS[match[2]]);
  return Number(match[3].replace(/,/g, ""));
}

const PARTS = [
  ["transmission", "전송", "전송 투자비"],
  ["ip", "IP", "IP 투자비"],
  ["line", "선로", "선로 투자비"],
] as const;
const LINE_TYPES = ["포설", "가공", "코어임차", "회선임차"] as const;

export function parseTechReply(text: string): ParsedTechReply {
  const breakdown: Partial<InvestmentBreakdown> = {};
  const missing: string[] = [];
  for (const [key, keyword, label] of PARTS) {
    const amount = amountAfter(text, keyword);
    if (amount === undefined) missing.push(label);
    else breakdown[key] = amount;
  }
  const lineType = LINE_TYPES.find((type) => text.includes(type));
  if (!lineType) missing.push("선로구분");

  // "불가능"에 "가능"이 들어 있어 불가를 먼저 본다.
  const result: TechReplyResult | undefined = /조건부/.test(text)
    ? "조건부가능"
    : /불가/.test(text)
      ? "불가"
      : /가능/.test(text)
        ? "가능"
        : undefined;
  return { result, breakdown, lineType, missing };
}
