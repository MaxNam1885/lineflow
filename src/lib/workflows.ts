import type { Circuit, Quote } from "../types";
import { getContractEndDate } from "./date";

export function createRenewalQuote(
  circuit: Circuit,
  quoteNumber: string,
  today: string,
): Quote {
  return {
    id: crypto.randomUUID(),
    quoteNumber,
    customerId: circuit.customerId,
    productType: circuit.productType,
    parentAddress: circuit.parentAddress,
    childAddress: circuit.childAddress,
    specification: circuit.specification,
    circuitCount: 1,
    contractMonths: 36,
    monthlyPrice: circuit.monthlyPrice,
    monthlyCost: circuit.monthlyCost ?? 0,
    investmentCost: 0,
    // 회선료와 월 원가는 지금 회선 값을 가져오고, 투자비는 아직 모른다.
    entered: {
      monthlyPrice: true,
      monthlyCost: circuit.monthlyCost !== undefined,
      investmentCost: false,
    },
    status: "견적요청",
    quoteDate: today,
    lastContactDate: "",
    nextFollowUpDate: "",
    memo: `재약정 대상 회선: ${circuit.circuitNumber}`,
    linkedCircuitId: circuit.id,
    createdAt: today,
    updatedAt: today,
  };
}
export function createCircuitFromWonQuote(
  quote: Quote,
  circuitNumber: string,
  today: string,
): Circuit {
  return {
    id: crypto.randomUUID(),
    circuitNumber,
    customerId: quote.customerId,
    productType: quote.productType,
    specification: quote.specification,
    parentAddress: quote.parentAddress,
    childAddress: quote.childAddress,
    monthlyPrice: quote.monthlyPrice,
    monthlyCost: quote.monthlyCost,
    contractStartDate: today,
    contractMonths: quote.contractMonths,
    contractEndDate: getContractEndDate(today, quote.contractMonths),
    status: "사용중",
    memo: `수주 견적 ${quote.quoteNumber}에서 생성`,
    linkedQuoteId: quote.id,
    activationDate: today,
    renewalStatus: "미착수",
  };
}

/** 수주 견적의 회선 수만큼 회선을 만든다. 번호는 같은 연도의 기존 최대 번호 다음부터 부여한다. */
export function createCircuitsFromWonQuote(
  quote: Quote,
  existingCircuitNumbers: string[],
  today: string,
): Circuit[] {
  const prefix = `L-${today.slice(0, 4)}-`;
  const lastSequence = existingCircuitNumbers
    .filter((number) => number.startsWith(prefix))
    .map((number) => Number(number.slice(prefix.length)))
    .filter((sequence) => Number.isInteger(sequence))
    .reduce((max, sequence) => Math.max(max, sequence), 0);
  const count = Math.max(1, Math.floor(quote.circuitCount || 1));

  return Array.from({ length: count }, (_, index) => {
    const circuit = createCircuitFromWonQuote(
      quote,
      `${prefix}${String(lastSequence + index + 1).padStart(3, "0")}`,
      today,
    );
    return count > 1
      ? { ...circuit, memo: `${circuit.memo} (${index + 1}/${count})` }
      : circuit;
  });
}
