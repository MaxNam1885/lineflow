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
/** 수주 견적의 회선 자리 하나. 연결된 회선이 없으면 circuit 이 null 이다. */
export interface CircuitSlot {
  lineNo: number;
  circuit: Circuit | null;
}

/**
 * 수주 견적의 회선 수만큼 자리를 만들고, 이미 연결된 회선을 순번대로 앉힌다.
 * 순번이 없는 예전 회선은 비어 있는 가장 앞자리에 앉힌다(회선번호 순).
 */
export function circuitSlots(quote: Quote, circuits: Circuit[]): CircuitSlot[] {
  const count = Math.max(1, Math.floor(quote.circuitCount || 1));
  const linked = circuits.filter((c) => c.linkedQuoteId === quote.id);
  const slots: CircuitSlot[] = Array.from({ length: count }, (_, index) => ({
    lineNo: index + 1,
    circuit: null,
  }));
  const unplaced: Circuit[] = [];
  for (const circuit of linked) {
    const slot = slots.find(
      (item) => item.lineNo === circuit.quoteLineNo && !item.circuit,
    );
    if (slot) slot.circuit = circuit;
    else unplaced.push(circuit);
  }
  unplaced
    .sort((a, b) => a.circuitNumber.localeCompare(b.circuitNumber))
    .forEach((circuit) => {
      const free = slots.find((item) => !item.circuit);
      // 견적의 회선 수보다 많이 연결돼 있으면 뒤에 덧붙여 보여 준다.
      if (free) free.circuit = circuit;
      else slots.push({ lineNo: slots.length + 1, circuit });
    });
  return slots;
}

/**
 * 수주 견적에서 아직 없는 회선만 만든다.
 *
 * - id 는 견적과 순번으로 정해져 있어, 같은 요청을 다시 보내도 같은 회선이 된다.
 * - 회선번호(업무용 번호)는 비워 둔다. 실제 번호를 받으면 회선 화면에서 넣는다.
 * - 약정은 개통일부터 세므로 개통 전에는 약정 시작·종료일을 비워 두고 "개통대기"로 둔다.
 * - 월 회선료·월 원가는 회선 1개 기준인 견적 값을 그대로 가져온다(회선 수를 곱하지 않는다).
 */
export function planCircuitsForQuote(
  quote: Quote,
  circuits: Circuit[],
  today: string,
  options: {
    monthlyPrice: number;
    monthlyCost?: number;
    documentVersion?: number;
  },
): Circuit[] {
  const slots = circuitSlots(quote, circuits);
  const count = Math.max(1, Math.floor(quote.circuitCount || 1));
  return slots
    .filter((slot) => !slot.circuit && slot.lineNo <= count)
    .map((slot) => ({
      id: `${quote.id}-c${slot.lineNo}`,
      circuitNumber: "",
      customerId: quote.customerId,
      productType: quote.productType,
      specification: quote.specification,
      parentAddress: quote.parentAddress,
      childAddress: quote.childAddress,
      monthlyPrice: options.monthlyPrice,
      monthlyCost: options.monthlyCost,
      contractStartDate: "",
      contractMonths: quote.contractMonths,
      contractEndDate: "",
      status: "개통대기" as const,
      memo: `수주 견적 ${quote.quoteNumber}에서 생성 (${slot.lineNo}/${count})`,
      linkedQuoteId: quote.id,
      quoteLineNo: slot.lineNo,
      quoteDocumentVersion: options.documentVersion,
      orderDate: quote.wonAt ?? today,
      renewalStatus: "미착수" as const,
    }));
}

/** 개통 처리: 실제 개통일을 적고 그날부터 약정을 센다. */
export function activateCircuit(
  circuit: Circuit,
  activationDate: string,
): Circuit {
  const months = circuit.contractMonths ?? 0;
  return {
    ...circuit,
    status: "사용중",
    activationDate,
    contractStartDate: activationDate,
    contractEndDate: months
      ? getContractEndDate(activationDate, months)
      : circuit.contractEndDate,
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
