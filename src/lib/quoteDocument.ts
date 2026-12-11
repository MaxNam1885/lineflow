/**
 * 고객용 견적서. 확정하면 그때의 조건을 버전으로 담아 두고, 이후 견적이나 기준값이 바뀌어도 고치지 않는다.
 *
 * 금액 기준(프로젝트 기존 기준): 모든 금액은 VAT 별도 공급가액이다. 부가세 10%는 따로 보여 준다.
 * 월 요금과 일회성 설치비 모두 같은 기준을 쓴다.
 *
 * 고객 청구 설치비(installFee)는 견적 전체에 한 번 청구하는 판매 금액이다. 회선 수를 곱하지 않는다.
 * 기술팀 투자비(investmentCost)는 회사의 내부 구축 원가로, 손익 계산에만 쓰고 견적서에는 넣지 않는다.
 * 두 값은 서로 채워 주지 않는다.
 */
import type { Quote, QuoteDocument } from "../types";
import { amountOf } from "./quoteCosts";
import { customerSnapshot } from "./rfp";

export const VAT_RATE = 0.1;

/** 고객에게 보여 줄 조건. 내부 원가·투자비·메모는 여기에 넣지 않는다. */
export type DocumentTerms = Omit<
  QuoteDocument,
  "id" | "version" | "issuedAt" | "sentAt" | "nextContactDate" | "monthlyPrice"
> & { monthlyPrice: number | null };

/** 지금 견적에서 고객에게 낼 조건을 뽑는다. */
export function draftTerms(
  quote: Quote,
  customerName: string,
  validUntil: string,
): DocumentTerms {
  return {
    quoteId: quote.id,
    quoteNumber: quote.quoteNumber,
    customerName,
    productType: quote.productType,
    specification: quote.specification,
    circuitCount: quote.circuitCount,
    contractMonths: quote.contractMonths,
    parentAddress: quote.parentAddress,
    childAddress: quote.childAddress,
    conditions: (quote.offerConditions ?? "").trim(),
    monthlyPrice: amountOf(quote, "monthlyPrice"),
    installFee: quote.installFee ?? null,
    vatRate: VAT_RATE,
    validUntil,
    // 여러 구간 요청이면 사내 금액을 뺀 사본을 함께 둔다.
    ...(quote.rfp ? { rfp: customerSnapshot(quote.rfp) } : {}),
  };
}

const TERM_KEYS = [
  "quoteNumber",
  "customerName",
  "productType",
  "specification",
  "circuitCount",
  "contractMonths",
  "parentAddress",
  "childAddress",
  "conditions",
  "monthlyPrice",
  "installFee",
  "vatRate",
  "validUntil",
] as const;

const sameRfp = (a: DocumentTerms, b: DocumentTerms | QuoteDocument) =>
  JSON.stringify(a.rfp ?? null) === JSON.stringify(b.rfp ?? null);

export function sameTerms(a: DocumentTerms, b: DocumentTerms | QuoteDocument) {
  return TERM_KEYS.every((key) => a[key] === b[key]) && sameRfp(a, b);
}

/** 유효기한만 빼고 같은지. 수정본을 만들 때 유효기한을 새로 잡을지 정하는 데 쓴다. */
export function sameOffer(a: DocumentTerms, b: DocumentTerms | QuoteDocument) {
  return (
    TERM_KEYS.filter((key) => key !== "validUntil").every(
      (key) => a[key] === b[key],
    ) && sameRfp(a, b)
  );
}

/** 고객 청구 설치비를 읽는 말. 빈칸은 아직 정하지 않은 것이고, 0은 받지 않기로 한 것이다. */
export function installFeeText(installFee: number | null | undefined) {
  if (installFee === null || installFee === undefined) return "별도 협의";
  if (installFee === 0) return "설치비 없음";
  return `${installFee.toLocaleString("ko-KR")}원`;
}

/** 한 견적의 견적서를 버전 순서로 */
export function documentsOf(documents: QuoteDocument[], quoteId: string) {
  return documents
    .filter((document) => document.quoteId === quoteId)
    .sort((a, b) => a.version - b.version);
}

/**
 * 견적서를 확정한다. 마지막 버전과 조건이 같으면 새로 만들지 않고 그 버전을 돌려준다.
 * 그래서 같은 조건으로 여러 번 눌러도 버전이 늘지 않는다.
 */
export function confirmDocument(
  documents: QuoteDocument[],
  terms: DocumentTerms,
  today: string,
): { document: QuoteDocument; created: boolean } {
  if (terms.monthlyPrice === null)
    throw new RangeError(
      "회선당 월 요금을 정해야 견적서를 확정할 수 있습니다.",
    );
  const own = documentsOf(documents, terms.quoteId);
  const last = own[own.length - 1];
  if (last && sameTerms(terms, last)) return { document: last, created: false };
  const version = (last?.version ?? 0) + 1;
  return {
    document: {
      ...terms,
      monthlyPrice: terms.monthlyPrice,
      id: `${terms.quoteId}-v${version}`,
      version,
      issuedAt: today,
    },
    created: true,
  };
}

/** 실제로 보낸 날을 적는다. 조건은 건드리지 않는다. */
export function recordSent(
  document: QuoteDocument,
  sentAt: string,
  nextContactDate: string,
): QuoteDocument {
  return {
    ...document,
    sentAt,
    ...(nextContactDate ? { nextContactDate } : {}),
  };
}

/** 가장 나중에 보낸 견적서. 같은 날이면 높은 버전. */
export function latestSent(documents: QuoteDocument[], quoteId: string) {
  return documentsOf(documents, quoteId)
    .filter((document) => document.sentAt)
    .sort(
      (a, b) =>
        (a.sentAt ?? "").localeCompare(b.sentAt ?? "") || a.version - b.version,
    )
    .pop();
}

/** 견적서에 찍는 금액. 공급가액(VAT 별도), 부가세, 합계를 나눠 준다. */
export function documentMoney(
  document: Pick<
    QuoteDocument,
    | "monthlyPrice"
    | "circuitCount"
    | "contractMonths"
    | "installFee"
    | "vatRate"
  >,
) {
  const vat = (amount: number) => Math.round(amount * document.vatRate);
  const monthlyTotal = document.monthlyPrice * document.circuitCount;
  const install = document.installFee;
  return {
    monthlyPerCircuit: document.monthlyPrice,
    monthlyTotal,
    monthlyVat: vat(monthlyTotal),
    monthlyWithVat: monthlyTotal + vat(monthlyTotal),
    install,
    installVat: install === null ? null : vat(install),
    installWithVat: install === null ? null : install + vat(install),
    /** 약정기간 전체 공급가액: 전체 월 요금 × 약정개월 + 설치비 */
    contractTotal: monthlyTotal * document.contractMonths + (install ?? 0),
  };
}
