/**
 * 여러 구간·가격 대안이 있는 요청(RFP)의 규칙.
 *
 * 합산 규칙
 * - 금액은 "가격안 하나 × 고른 구간들"로만 더한다. 서로 다른 가격안(36개월·60개월·IRU)은 절대 더하지 않는다.
 * - 함께 제공해야 하는 구간(bundle)은 하나를 고르면 나머지도 따라온다.
 * - 고객이 하나만 고르는 대안(choiceGroup)은 한 번에 하나만 들어간다.
 * - NO BID 구간, 장래 확장 구간은 합계에 넣지 않는다.
 * - 이미 요금에 포함된 항목(included)은 다시 더하지 않는다.
 * - 빈칸(null)은 아직 모르는 값이다. 0원으로 치지 않고 "무엇이 빠졌는지" 돌려준다.
 */
import type {
  Circuit,
  Quote,
  Rfp,
  RfpAnswerStatus,
  RfpDeliverableStatus,
  RfpLeadTime,
  RfpOption,
  RfpPrice,
  RfpRequirement,
  RfpSegment,
  RfpSegmentStatus,
  RfpSelection,
} from "../types";

export function emptyRfp(today: string): Rfp {
  return {
    customerRef: "",
    receivedAt: today,
    dueDate: "",
    commonTerms: "",
    segments: [],
    options: [],
    prices: [],
    requirements: [],
    deliverables: [],
    questions: [],
  };
}

export const priceOf = (rfp: Rfp, segmentId: string, optionId: string) =>
  rfp.prices.find(
    (price) => price.segmentId === segmentId && price.optionId === optionId,
  );

/** 합계에 넣을 수 있는 구간인지 */
const quotable = (segment: RfpSegment) =>
  segment.status !== "NO BID" && segment.role !== "장래 확장";

/** 함께 제공해야 하는 구간을 채워 넣는다. 순서는 요청에 적힌 순서. */
export function withBundles(rfp: Rfp, segmentIds: string[]) {
  const bundles = new Set(
    rfp.segments
      .filter((segment) => segmentIds.includes(segment.id) && segment.bundle)
      .map((segment) => segment.bundle),
  );
  return rfp.segments
    .filter(
      (segment) =>
        segmentIds.includes(segment.id) ||
        (segment.bundle && bundles.has(segment.bundle) && quotable(segment)),
    )
    .map((segment) => segment.id);
}

/**
 * 먼저 제시하는 구성: 기본 가격안 + 필수 구간 + 대안 묶음마다 맨 앞의 하나.
 * 추가 옵션과 장래 확장은 넣지 않는다.
 */
export function defaultSelection(rfp: Rfp): RfpSelection {
  const option =
    rfp.options.find((item) => item.kind === "기본") ?? rfp.options[0];
  const seen = new Set<string>();
  const segmentIds = rfp.segments
    .filter((segment) => {
      if (!quotable(segment)) return false;
      if (segment.role === "필수") return true;
      if (segment.role !== "대안" || !segment.choiceGroup) return false;
      if (seen.has(segment.choiceGroup)) return false;
      seen.add(segment.choiceGroup);
      return true;
    })
    .map((segment) => segment.id);
  return { optionId: option?.id ?? "", segmentIds };
}

/** 고른 구성에 문제가 있으면 이유를 돌려준다. 비어 있으면 괜찮다. */
export function selectionProblems(rfp: Rfp, selection: RfpSelection) {
  const problems: string[] = [];
  if (!rfp.options.some((option) => option.id === selection.optionId))
    problems.push("가격안을 골라 주세요.");
  const chosen = rfp.segments.filter((segment) =>
    selection.segmentIds.includes(segment.id),
  );
  if (!chosen.length) problems.push("구간을 하나 이상 골라 주세요.");
  for (const segment of chosen) {
    if (segment.status === "NO BID")
      problems.push(`${segment.name}: NO BID 구간은 고를 수 없습니다.`);
    if (segment.role === "장래 확장")
      problems.push(
        `${segment.name}: 장래 확장 조건은 지금 계약 대상이 아닙니다.`,
      );
  }
  const groups = new Map<string, string[]>();
  for (const segment of chosen)
    if (segment.choiceGroup)
      groups.set(segment.choiceGroup, [
        ...(groups.get(segment.choiceGroup) ?? []),
        segment.name,
      ]);
  for (const names of groups.values())
    if (names.length > 1)
      problems.push(
        `${names.join(", ")}은(는) 하나만 고르는 대안입니다. 하나만 골라 주세요.`,
      );
  return problems;
}

export interface SelectionLine {
  segment: RfpSegment;
  price: RfpPrice | undefined;
  /** 이 구간의 월 합계(단가 × 수량 + 따로 청구하는 항목) */
  mrc: number | null;
  /** 이 구간의 일회성 합계 */
  nrc: number | null;
}

export interface SelectionTotal {
  option: RfpOption | undefined;
  lines: SelectionLine[];
  mrc: number | null;
  nrc: number | null;
  /** IRU: 사용권 대가와 연 유지관리비. 월 요금과 더하지 않는다. */
  iruFee: number | null;
  omFeeYearly: number | null;
  /** 약정기간 전체 금액: 월 합계 × 약정개월 + 일회성. 약정개월이 없으면 null */
  contractValue: number | null;
  /** 금액을 내지 못한 이유 */
  missing: string[];
}

const sumOrNull = (values: Array<number | null>) =>
  values.some((value) => value === null)
    ? null
    : values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

/** 가격안 하나로 고른 구간들의 합계. 다른 가격안의 금액은 보지 않는다. */
export function selectionTotal(
  rfp: Rfp,
  selection: RfpSelection,
): SelectionTotal {
  const option = rfp.options.find((item) => item.id === selection.optionId);
  const ids = withBundles(rfp, selection.segmentIds);
  const missing: string[] = [];
  const lines: SelectionLine[] = rfp.segments
    .filter((segment) => ids.includes(segment.id) && quotable(segment))
    .map((segment) => {
      const price = priceOf(rfp, segment.id, selection.optionId);
      if (!price) {
        missing.push(`${segment.name}: 이 가격안의 금액이 없습니다.`);
        return { segment, price, mrc: null, nrc: null };
      }
      const times = price.perUnit ? segment.quantity : 1;
      // 이미 요금에 들어 있는 항목은 다시 더하지 않는다.
      const extra = (price.charges ?? []).filter((charge) => !charge.included);
      const iru = option?.contractType === "IRU";
      const mrc = iru
        ? 0
        : price.mrc === null
          ? null
          : sumOrNull([
              price.mrc * times,
              ...extra.map((charge) => charge.mrc),
            ]);
      const nrc =
        price.nrc === null
          ? null
          : sumOrNull([
              price.nrc * times,
              ...extra.map((charge) => charge.nrc),
            ]);
      if (mrc === null) missing.push(`${segment.name}: 월 요금(MRC) 미정`);
      if (nrc === null) missing.push(`${segment.name}: 일회성 요금(NRC) 미정`);
      return { segment, price, mrc, nrc };
    });
  const iru = option?.contractType === "IRU";
  const perUnitSum = (pick: (price: RfpPrice) => number | null | undefined) =>
    sumOrNull(
      lines.map((line) => {
        const value = line.price ? pick(line.price) : null;
        if (value === null || value === undefined) return null;
        return value * (line.price?.perUnit ? line.segment.quantity : 1);
      }),
    );
  const mrc = lines.length ? sumOrNull(lines.map((line) => line.mrc)) : null;
  const nrc = lines.length ? sumOrNull(lines.map((line) => line.nrc)) : null;
  const months = option?.contractMonths ?? null;
  return {
    option,
    lines,
    mrc,
    nrc,
    iruFee: iru ? perUnitSum((price) => price.iruFee) : null,
    omFeeYearly: iru ? perUnitSum((price) => price.omFeeYearly) : null,
    contractValue:
      !iru && mrc !== null && nrc !== null && months !== null
        ? mrc * months + nrc
        : null,
    missing,
  };
}

/**
 * 같은 구간을 가격안별로 나란히 견준다. 가격안끼리 더하지 않는다.
 * 그 구간들에 금액이 한 줄도 없는 가격안은 뺀다.
 */
export function compareOptions(rfp: Rfp, segmentIds: string[]) {
  const ids = withBundles(rfp, segmentIds);
  return rfp.options
    .filter((option) =>
      ids.some((segmentId) => priceOf(rfp, segmentId, option.id)),
    )
    .map((option) => selectionTotal(rfp, { optionId: option.id, segmentIds }));
}

/** 지금 보고 있는 구성: 수주한 구성 → 담당자가 고른 구성 → 먼저 제시하는 구성 */
export const currentSelection = (rfp: Rfp) =>
  rfp.award ?? rfp.selection ?? defaultSelection(rfp);

const PRODUCT = (service: string) =>
  /인터넷|DIA|트래픽/i.test(service)
    ? ("인터넷전용회선" as const)
    : ("전용회선" as const);

/**
 * 견적의 요약 값(주소·약정·금액)을 지금 보고 있는 구성에 맞춘다.
 * 목록·수익률·견적서는 이 요약 값을 쓰므로, 대안 금액이 겹쳐 더해지지 않는다.
 * 금액은 고른 구성 전체의 합이라 회선 수는 1로 둔다.
 */
export function syncQuoteFromRfp(quote: Quote): Quote {
  const rfp = quote.rfp;
  if (!rfp || !rfp.segments.length) return quote;
  const selection = currentSelection(rfp);
  const total = selectionTotal(rfp, selection);
  const segments = total.lines.map((line) => line.segment);
  const first = segments[0] ?? rfp.segments[0];
  const more = segments.length > 1 ? ` 외 ${segments.length - 1}구간` : "";
  const option = total.option;
  const won = option?.currency === "KRW" && option.contractType === "임대";
  const entered = { ...quote.entered };
  const next: Quote = {
    ...quote,
    productType: PRODUCT(first.service),
    parentAddress: first.aEnd,
    childAddress: `${first.zEnd}${more}`.trim(),
    specification:
      first.bandwidth || `${first.quantity} ${first.unit}`.trim() || "-",
    circuitCount: 1,
    contractMonths: option?.contractMonths ?? quote.contractMonths,
    entered,
  };
  // 원화 임대 가격안만 수익률 계산에 넣는다.
  entered.monthlyPrice = won && total.mrc !== null;
  next.monthlyPrice = entered.monthlyPrice ? (total.mrc ?? 0) : 0;
  const internal = (key: "monthlyCost" | "investment") =>
    total.lines.map((line) => {
      const value = line.price?.[key];
      if (value === null || value === undefined) return null;
      return key === "monthlyCost" && line.price?.perUnit
        ? value * line.segment.quantity
        : value;
    });
  // 구간별 사내 금액을 하나도 적지 않았으면 견적에 있던 값(기술팀 회신 등)을 그대로 둔다.
  for (const [key, field] of [
    ["monthlyCost", "monthlyCost"],
    ["investment", "investmentCost"],
  ] as const) {
    const values = internal(key);
    if (values.every((value) => value === null)) continue;
    const sum = sumOrNull(values);
    entered[field] = sum !== null;
    next[field] = sum ?? 0;
  }
  return next;
}

export function setSegmentStatus(
  rfp: Rfp,
  segmentId: string,
  status: RfpSegmentStatus,
  statusNote = "",
): Rfp {
  return {
    ...rfp,
    segments: rfp.segments.map((segment) =>
      segment.id === segmentId ? { ...segment, status, statusNote } : segment,
    ),
  };
}

/** 이 구간(과 가격안)에 적용되는 조건. 공통 조건은 예외로 뺀 구간에 적용하지 않는다. */
export function requirementsFor(
  rfp: Rfp,
  segmentId: string,
  optionId?: string,
): RfpRequirement[] {
  return rfp.requirements.filter((requirement) => {
    const common = requirement.segmentIds.length === 0;
    if (common && requirement.exceptSegmentIds?.includes(segmentId))
      return false;
    if (!common && !requirement.segmentIds.includes(segmentId)) return false;
    if (optionId && requirement.optionIds?.length)
      return requirement.optionIds.includes(optionId);
    return true;
  });
}

/**
 * 공급자 답변을 적는다. 고객 요구값을 공급자 값으로 옮겨 적지 않는다.
 * 부분 동의·불가는 사유가 있어야 한다.
 */
export function answerRequirement(
  rfp: Rfp,
  requirementId: string,
  reply: {
    answer: RfpAnswerStatus;
    offeredValue?: string;
    reason?: string;
    evidence?: string;
    reviewer?: string;
  },
): Rfp {
  if (
    (reply.answer === "부분 동의" || reply.answer === "불가") &&
    !reply.reason?.trim()
  )
    throw new RangeError("부분 동의·불가는 차이 또는 예외 사유를 적어 주세요.");
  return {
    ...rfp,
    requirements: rfp.requirements.map((requirement) =>
      requirement.id === requirementId
        ? {
            ...requirement,
            answer: reply.answer,
            offeredValue: reply.offeredValue?.trim() || undefined,
            reason: reply.reason?.trim() || undefined,
            evidence: reply.evidence?.trim() || requirement.evidence,
            reviewer: reply.reviewer?.trim() || requirement.reviewer,
          }
        : requirement,
    ),
  };
}

/** 제출물 상태. 실제 자료 이름이 없으면 "첨부 완료"로 바꾸지 않는다. */
export function setDeliverable(
  rfp: Rfp,
  deliverableId: string,
  status: RfpDeliverableStatus,
  fileName = "",
): Rfp {
  if (status === "첨부 완료" && !fileName.trim())
    throw new RangeError("실제 자료를 등록해야 첨부 완료로 바꿀 수 있습니다.");
  return {
    ...rfp,
    deliverables: rfp.deliverables.map((deliverable) =>
      deliverable.id === deliverableId
        ? {
            ...deliverable,
            status,
            fileName:
              status === "첨부 완료" ? fileName.trim() : deliverable.fileName,
          }
        : deliverable,
    ),
  };
}

/** 후속 메일의 변경을 적용한다. 적힌 구간·항목만 바꾸고, 이미 적용한 변경은 다시 적용하지 않는다. */
export function applyAmendment(
  rfp: Rfp,
  amendmentId: string,
  today: string,
): Rfp {
  const amendment = rfp.amendments?.find((item) => item.id === amendmentId);
  if (!amendment || amendment.appliedAt) return rfp;
  return {
    ...rfp,
    segments: rfp.segments.map((segment) => {
      const changes = amendment.changes.filter(
        (change) => change.segmentId === segment.id,
      );
      if (!changes.length) return segment;
      const next = { ...segment };
      for (const change of changes) {
        if (change.field === "quantity") next.quantity = Number(change.after);
        else next[change.field] = change.after;
      }
      // 조건이 바뀌었으니 다시 검토한다.
      return { ...next, status: "기술 검토" as const };
    }),
    amendments: rfp.amendments?.map((item) =>
      item.id === amendmentId ? { ...item, appliedAt: today } : item,
    ),
  };
}

/** 수주 뒤 만들어질 계약 수. 구간 하나가 계약 하나다. 가격 대안이나 검토 항목은 세지 않는다. */
export function awardSegmentIds(rfp: Rfp, award: RfpSelection) {
  return withBundles(rfp, award.segmentIds).filter((id) =>
    rfp.segments.some((segment) => segment.id === id && quotable(segment)),
  );
}

/**
 * 고객이 채택한 구간과 가격안으로 회선·계약을 만든다.
 * - 구간 하나가 계약 하나. 같은 구간의 다른 가격안(12개월·36개월)은 계약을 늘리지 않는다.
 * - id 가 견적과 구간으로 정해져 있어 다시 눌러도 같은 계약이 된다.
 * - 약정은 개통일부터 세므로 "개통대기"로 만든다.
 */
export function awardContracts(
  quote: Quote,
  award: RfpSelection,
  circuits: Circuit[],
  today: string,
  documentVersion?: number,
): Circuit[] {
  const rfp = quote.rfp;
  if (!rfp) return [];
  const problems = selectionProblems(rfp, award);
  if (problems.length) throw new RangeError(problems.join(" "));
  const total = selectionTotal(rfp, award);
  const option = total.option;
  return total.lines
    .filter(
      (line) =>
        !circuits.some(
          (circuit) =>
            circuit.linkedQuoteId === quote.id &&
            circuit.rfpSegmentId === line.segment.id,
        ),
    )
    .map((line) => {
      const { segment, price } = line;
      const times = price?.perUnit ? segment.quantity : 1;
      const cost = price?.monthlyCost;
      return {
        id: `${quote.id}-seg-${segment.id}`,
        circuitNumber: "",
        customerId: quote.customerId,
        productType: PRODUCT(segment.service),
        serviceLabel: segment.service,
        specification:
          segment.bandwidth || `${segment.quantity} ${segment.unit}`,
        quantity: segment.quantity,
        unit: segment.unit,
        currency: option?.currency,
        parentAddress: segment.aEnd,
        childAddress: segment.zEnd,
        // 이 구간 전체의 월 요금(단가 × 수량)
        monthlyPrice: line.mrc ?? 0,
        monthlyCost:
          cost === null || cost === undefined ? undefined : cost * times,
        contractStartDate: "",
        contractMonths: option?.contractMonths ?? undefined,
        contractEndDate: "",
        status: "개통대기" as const,
        memo: `수주 견적 ${quote.quoteNumber}에서 생성 (${segment.name} · ${option?.name ?? ""})`,
        linkedQuoteId: quote.id,
        rfpSegmentId: segment.id,
        quoteLineNo:
          rfp.segments.findIndex((item) => item.id === segment.id) + 1,
        quoteDocumentVersion: documentVersion,
        orderDate: quote.wonAt ?? today,
        renewalStatus: "미착수" as const,
      };
    });
}

/** 수주를 적는다. 채택한 구간은 수주로, 견적을 냈지만 채택되지 않은 구간은 그대로 둔다(부분 수주). */
export function recordAward(rfp: Rfp, award: RfpSelection): Rfp {
  const ids = awardSegmentIds(rfp, award);
  return {
    ...rfp,
    award: { optionId: award.optionId, segmentIds: ids },
    segments: rfp.segments.map((segment) =>
      ids.includes(segment.id)
        ? { ...segment, status: "수주" as const }
        : segment,
    ),
  };
}

/** 이 견적에서 만들어져야 하는 계약 수 */
export function expectedContractCount(quote: Quote) {
  if (!quote.rfp) return Math.max(1, Math.floor(quote.circuitCount || 1));
  return quote.rfp.award
    ? awardSegmentIds(quote.rfp, quote.rfp.award).length
    : 0;
}

/**
 * 고객 문서에 담을 사본: 사내 원가·투자비와 원문을 뺀다.
 * 발송본에 넣어 두면 이후 요청이 바뀌어도 그때 낸 구간·가격안·답변·첨부 목록이 남는다.
 */
export function customerSnapshot(rfp: Rfp): Rfp {
  return JSON.parse(
    JSON.stringify({
      ...rfp,
      prices: rfp.prices.map((price) => {
        const { monthlyCost: _cost, investment: _investment, ...rest } = price;
        return rest;
      }),
      sources: (rfp.sources ?? []).map((source) => {
        const { text: _text, ...rest } = source;
        return rest;
      }),
    }),
  ) as Rfp;
}

/** 두 시점의 요청에서 달라진 것을 사람이 읽는 말로 */
export function diffRfp(before: Rfp, after: Rfp): string[] {
  const changes: string[] = [];
  for (const segment of after.segments) {
    const old = before.segments.find((item) => item.id === segment.id);
    if (!old) {
      changes.push(`${segment.name}: 구간 추가`);
      continue;
    }
    for (const [key, label] of [
      ["aEnd", "A-end"],
      ["zEnd", "Z-end"],
      ["bandwidth", "대역폭"],
      ["quantity", "수량"],
      ["status", "상태"],
    ] as const)
      if (old[key] !== segment[key])
        changes.push(`${segment.name} ${label}: ${old[key]} → ${segment[key]}`);
  }
  for (const segment of before.segments)
    if (!after.segments.some((item) => item.id === segment.id))
      changes.push(`${segment.name}: 구간 삭제`);
  for (const price of after.prices) {
    const old = priceOf(before, price.segmentId, price.optionId);
    const name = `${after.segments.find((s) => s.id === price.segmentId)?.name ?? ""} · ${after.options.find((o) => o.id === price.optionId)?.name ?? ""}`;
    if (!old) changes.push(`${name}: 가격 추가`);
    else
      for (const key of ["mrc", "nrc"] as const)
        if (old[key] !== price[key])
          changes.push(
            `${name} ${key.toUpperCase()}: ${old[key] ?? "미정"} → ${price[key] ?? "미정"}`,
          );
  }
  for (const requirement of after.requirements) {
    const old = before.requirements.find((item) => item.id === requirement.id);
    if (
      old &&
      (old.answer !== requirement.answer ||
        old.offeredValue !== requirement.offeredValue)
    )
      changes.push(
        `${requirement.topic} 답변: ${old.answer}${old.offeredValue ? ` ${old.offeredValue}` : ""} → ${requirement.answer}${requirement.offeredValue ? ` ${requirement.offeredValue}` : ""}`,
      );
  }
  return changes;
}

export function leadTimeText(leadTime: RfpLeadTime | undefined) {
  if (!leadTime) return "미정";
  if (leadTime.kind === "날짜") return leadTime.date || "미정";
  // 기준 사건이 일어난 날이 정해지기 전에는 날짜를 만들지 않는다.
  return `${leadTime.event ?? "기준일"} 후 ${leadTime.amount ?? "?"}${leadTime.unit ?? "주"}`;
}

/** 금액 표기. 원화는 "원", 그 밖에는 통화 코드를 앞에 붙인다. */
export function money(value: number | null | undefined, currency = "KRW") {
  if (value === null || value === undefined) return "미정";
  return currency === "KRW"
    ? `${value.toLocaleString("ko-KR")}원`
    : `${currency} ${value.toLocaleString("en-US")}`;
}
