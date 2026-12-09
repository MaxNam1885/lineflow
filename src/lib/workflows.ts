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
    monthlyCost: 0,
    investmentCost: 0,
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
