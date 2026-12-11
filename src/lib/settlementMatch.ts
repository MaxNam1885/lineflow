/**
 * 매출 파일의 정산 행을 회선·계약과 잇고, 실제 매출·임차비를 계약 기준과 견준다.
 *
 * - 정산 행의 회선번호(업무용 번호)로 계약을 찾는다. 회선의 내부 식별자(id)와는 다른 값이다.
 * - 비교 기준은 회선 1개의 월 단가다. 여러 회선 견적이어도 견적 합계를 쓰지 않는다.
 * - 월 정산만 견준다. 일회성 설치비·투자비는 여기서 다루지 않는다.
 * - 기준 금액은 VAT 별도다. 파일 금액이 VAT 포함으로 보이면 따로 알린다.
 */
import type { Circuit, Quote, QuoteDocument } from "../types";
import type { RevenueLine } from "./revenueLedger";
import { amountOf } from "./quoteCosts";

export type MatchState = "매칭됨" | "미매칭" | "확인 필요";

export interface Baseline {
  /** 회선 1개의 기준 월 요금(VAT 별도). 없으면 null. */
  monthlyPrice: number | null;
  /** 회선 1개의 기준 월 비용. 없으면 null. */
  monthlyCost: number | null;
  /** 기준을 어디서 가져왔는지 */
  source: string;
  /** 찾지 못한 값의 이름 */
  missing: string[];
}

export interface MatchedLine {
  line: RevenueLine;
  /** 파일(고른 정산월) 안에서의 순서 */
  index: number;
  state: MatchState;
  reason: string;
  /** 하나로 정해진 계약 */
  circuit?: Circuit;
  /** 번호가 같은 계약 후보 */
  candidates: Circuit[];
  baseline?: Baseline;
  /** 같은 회선번호를 가진 행 수(자기 자신 포함) */
  sameNumberRows: number;
  /** 같은 회선번호 행의 금액·임차비 합계. 비교는 이 합계로 한다. */
  groupAmount: number;
  groupLeaseCost: number;
  /** 실제 매출 − 기준 월 요금 */
  revenueDiff: number | null;
  /** 실제 임차비 − 기준 월 비용 */
  costDiff: number | null;
  /** 실제 매출이 기준의 1.1배라 VAT 포함 금액으로 보이는지 */
  vatSuspected: boolean;
}

/**
 * 회선번호 비교용 값. 앞뒤 공백만 정리한다.
 * 앞의 0, 대소문자, 하이픈은 번호의 일부일 수 있어 건드리지 않는다.
 */
export const circuitKey = (number: string) => number.trim();

function baselineOf(
  circuit: Circuit,
  quotes: Quote[],
  documents: QuoteDocument[],
): Baseline {
  const quote = quotes.find((item) => item.id === circuit.linkedQuoteId);
  const document = documents.find(
    (item) =>
      item.quoteId === circuit.linkedQuoteId &&
      item.version === circuit.quoteDocumentVersion,
  );
  const sources: string[] = [];
  let monthlyPrice: number | null = null;
  if (document) {
    // 계약에 적힌 견적서 버전의 값: 발행 당시 고객에게 낸 회선당 월 요금
    monthlyPrice = document.monthlyPrice;
    sources.push(`월 요금: 견적서 v${document.version}`);
  } else if (circuit.monthlyPrice > 0) {
    monthlyPrice = circuit.monthlyPrice;
    sources.push("월 요금: 계약에 저장된 값");
  } else if (quote) {
    monthlyPrice = amountOf(quote, "monthlyPrice");
    if (monthlyPrice !== null) sources.push("월 요금: 연결 견적의 지금 값");
  }
  let monthlyCost: number | null = null;
  if (circuit.monthlyCost !== undefined) {
    monthlyCost = circuit.monthlyCost;
    sources.push("월 비용: 계약에 저장된 값");
  } else if (quote) {
    monthlyCost = amountOf(quote, "monthlyCost");
    if (monthlyCost !== null) sources.push("월 비용: 연결 견적의 지금 값");
  }
  const missing: string[] = [];
  if (monthlyPrice === null) missing.push("기준 월 요금");
  if (monthlyCost === null) missing.push("기준 월 원가");
  return { monthlyPrice, monthlyCost, source: sources.join(" · "), missing };
}

export function matchSettlement(
  lines: RevenueLine[],
  circuits: Circuit[],
  quotes: Quote[],
  documents: QuoteDocument[],
  /** 정산월(YYYY-MM). 비우면 파일에서 가장 최근 달. */
  month?: string,
) {
  const months = [...new Set(lines.map((line) => line.month))]
    .filter(Boolean)
    .sort()
    .reverse();
  const selected = month && months.includes(month) ? month : (months[0] ?? "");
  const scoped = selected
    ? lines.filter((line) => line.month === selected)
    : lines;

  const byNumber = new Map<string, Circuit[]>();
  for (const circuit of circuits) {
    const key = circuitKey(circuit.circuitNumber);
    // 번호가 미정인 계약은 번호로 찾을 수 없다.
    if (!key) continue;
    byNumber.set(key, [...(byNumber.get(key) ?? []), circuit]);
  }
  const groups = new Map<string, RevenueLine[]>();
  for (const line of scoped) {
    const key = circuitKey(line.circuitNumber);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }

  const rows: MatchedLine[] = scoped.map((line, index) => {
    const key = circuitKey(line.circuitNumber);
    const group = key ? (groups.get(key) ?? [line]) : [line];
    const groupAmount = group.reduce((sum, item) => sum + item.amount, 0);
    const groupLeaseCost = group.reduce((sum, item) => sum + item.leaseCost, 0);
    const base = {
      line,
      index,
      candidates: [] as Circuit[],
      sameNumberRows: group.length,
      groupAmount,
      groupLeaseCost,
      revenueDiff: null,
      costDiff: null,
      vatSuspected: false,
    };
    if (!key)
      return {
        ...base,
        state: "확인 필요" as const,
        reason: "정산 행의 회선번호가 비어 있어 계약을 찾을 수 없습니다.",
      };
    const candidates = byNumber.get(key) ?? [];
    if (candidates.length === 0)
      return {
        ...base,
        state: "미매칭" as const,
        reason: `회선번호 ${key}(으)로 등록된 계약이 없습니다.`,
      };
    if (candidates.length > 1)
      return {
        ...base,
        candidates,
        state: "확인 필요" as const,
        reason: `회선번호 ${key}인 계약이 ${candidates.length}건 있어 하나로 정할 수 없습니다.`,
      };
    const circuit = candidates[0];
    const baseline = baselineOf(circuit, quotes, documents);
    const revenueDiff =
      baseline.monthlyPrice === null
        ? null
        : groupAmount - baseline.monthlyPrice;
    const costDiff =
      baseline.monthlyCost === null
        ? null
        : groupLeaseCost - baseline.monthlyCost;
    const notes: string[] = [];
    if (group.length > 1)
      notes.push(
        `같은 회선번호가 ${group.length}행 있습니다. 행은 그대로 두고 합계로 견줍니다.`,
      );
    if (baseline.missing.length)
      notes.push(
        `${baseline.missing.join(", ")}이(가) 없어 차이를 내지 못했습니다.`,
      );
    const terminated = circuit.status === "해지";
    if (terminated) notes.push("해지한 계약인데 매출이 잡혔습니다.");
    return {
      ...base,
      candidates,
      circuit,
      baseline,
      revenueDiff,
      costDiff,
      vatSuspected:
        baseline.monthlyPrice !== null &&
        baseline.monthlyPrice > 0 &&
        Math.abs(groupAmount - baseline.monthlyPrice * 1.1) <= 1,
      state: terminated ? ("확인 필요" as const) : ("매칭됨" as const),
      reason: notes.join(" "),
    };
  });
  const counts: Record<MatchState, number> = {
    매칭됨: 0,
    미매칭: 0,
    "확인 필요": 0,
  };
  for (const row of rows) counts[row.state] += 1;
  return { rows, counts, months, month: selected };
}
