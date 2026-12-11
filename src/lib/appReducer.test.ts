import { describe, expect, it } from "vitest";
import {
  activateCircuit,
  circuitSlots,
  planCircuitsForQuote,
} from "./workflows";
import { reducer } from "./appReducer";
import { confirmDocument, draftTerms } from "./quoteDocument";
import type { AppData, Circuit, Quote } from "../types";

const quote: Quote = {
  id: "q-1",
  quoteNumber: "Q-2026-900",
  customerId: "c-1",
  productType: "전용회선",
  parentAddress: "서울시 가상구 중심로 1",
  childAddress: "경기도 샘플시 연결로 2",
  specification: "1G",
  circuitCount: 2,
  contractMonths: 36,
  monthlyPrice: 700000,
  monthlyCost: 200000,
  investmentCost: 5000000,
  entered: { monthlyPrice: true, monthlyCost: true, investmentCost: true },
  status: "수주",
  quoteDate: "2026-12-10",
  lastContactDate: "",
  nextFollowUpDate: "",
  memo: "",
  createdAt: "2026-12-10",
  updatedAt: "2026-12-10",
  wonAt: "2026-12-20",
};
const options = {
  monthlyPrice: 700000,
  monthlyCost: 200000,
  documentVersion: 2,
};
const empty: AppData = {
  customers: [],
  quotes: [quote],
  circuits: [],
  targetMargin: 30,
};
const add = (state: AppData, circuits: Circuit[]) =>
  reducer(state, { type: "addCircuitsForQuote", quote, circuits });

describe("수주 견적에서 회선 만들기", () => {
  it("회선 수만큼 만들고 견적 조건을 회선 1개 기준으로 가져온다", () => {
    const planned = planCircuitsForQuote(quote, [], "2026-12-21", options);
    expect(planned).toHaveLength(2);
    expect(planned[0]).toMatchObject({
      id: "q-1-c1",
      linkedQuoteId: "q-1",
      quoteLineNo: 1,
      customerId: "c-1",
      specification: "1G",
      contractMonths: 36,
      // 2회선 합계(1,400,000)가 아니라 회선 1개의 월 단가
      monthlyPrice: 700000,
      monthlyCost: 200000,
      quoteDocumentVersion: 2,
      orderDate: "2026-12-20",
    });
    expect(planned[1].quoteLineNo).toBe(2);
  });

  it("업무용 회선번호는 비워 두고, 개통 전이라 약정 날짜도 비워 둔다", () => {
    const [circuit] = planCircuitsForQuote(quote, [], "2026-12-21", options);
    expect(circuit.circuitNumber).toBe("");
    expect(circuit.status).toBe("개통대기");
    expect(circuit.contractStartDate).toBe("");
    expect(circuit.contractEndDate).toBe("");
    expect(circuit.activationDate).toBeUndefined();
  });

  it("같은 요청을 다시 보내도 회선이 늘지 않는다", () => {
    const planned = planCircuitsForQuote(quote, [], "2026-12-21", options);
    const once = add(empty, planned);
    // 저장 실패 뒤 재시도: 예전 화면 상태로 만든 같은 계획이 한 번 더 들어온다.
    const twice = add(once, planned);
    const again = add(
      twice,
      planCircuitsForQuote(quote, twice.circuits, "2026-12-22", options),
    );
    expect(once.circuits).toHaveLength(2);
    expect(twice.circuits).toHaveLength(2);
    expect(again.circuits).toHaveLength(2);
  });

  it("일부만 있는 예전 견적은 빠진 회선만 만든다", () => {
    const legacy: Circuit = {
      ...planCircuitsForQuote(quote, [], "2026-12-21", options)[0],
      id: "circuit-old",
      circuitNumber: "L-2026-001",
      quoteLineNo: undefined,
      status: "사용중",
    };
    const planned = planCircuitsForQuote(
      quote,
      [legacy],
      "2026-12-21",
      options,
    );
    expect(planned.map((c) => c.quoteLineNo)).toEqual([2]);
    const state = add({ ...empty, circuits: [legacy] }, planned);
    expect(state.circuits).toHaveLength(2);
    expect(
      circuitSlots(quote, state.circuits).map((s) => s.circuit?.id),
    ).toEqual(["circuit-old", "q-1-c2"]);
  });

  it("다른 견적의 회선은 건드리지 않고, 다른 견적용 회선이 섞여 와도 넣지 않는다", () => {
    const other: Circuit = {
      ...planCircuitsForQuote(quote, [], "2026-12-21", options)[0],
      id: "q-9-c1",
      linkedQuoteId: "q-9",
    };
    const state = add(empty, [other]);
    expect(state.circuits).toHaveLength(0);
  });

  it("개통 처리하면 그날부터 약정을 센다", () => {
    const [circuit] = planCircuitsForQuote(quote, [], "2026-12-21", options);
    const active = activateCircuit(circuit, "2027-01-15");
    expect(active).toMatchObject({
      status: "사용중",
      activationDate: "2027-01-15",
      contractStartDate: "2027-01-15",
      contractEndDate: "2030-01-14",
      orderDate: "2026-12-20",
    });
  });
});

describe("견적서 확정과 발송을 함께 저장하기", () => {
  const document = confirmDocument(
    [],
    draftTerms(quote, "가상넷솔루션", "2027-01-09"),
    "2026-12-12",
  ).document;

  it("같은 버전 확정이 두 번 들어와도 견적서는 하나이고 처음 내용이 남는다", () => {
    const once = reducer(empty, {
      type: "confirmQuoteDocument",
      document,
      quote,
    });
    const twice = reducer(once, {
      type: "confirmQuoteDocument",
      document: { ...document, monthlyPrice: 1 },
      quote,
    });
    expect(twice.quoteDocuments).toHaveLength(1);
    expect(twice.quoteDocuments?.[0].monthlyPrice).toBe(700000);
  });

  it("발송 기록은 견적서와 견적을 한 번에 바꾼다", () => {
    const confirmed = reducer(empty, {
      type: "confirmQuoteDocument",
      document,
      quote: { ...quote, status: "기술검토" },
    });
    const sent = reducer(confirmed, {
      type: "recordDocumentSent",
      document: { ...document, sentAt: "2026-12-13" },
      quote: { ...quote, status: "견적제출", nextFollowUpDate: "2026-12-20" },
    });
    expect(sent.quoteDocuments?.[0].sentAt).toBe("2026-12-13");
    expect(sent.quotes[0]).toMatchObject({
      status: "견적제출",
      nextFollowUpDate: "2026-12-20",
    });
    expect(sent.quoteDocuments).toHaveLength(1);
  });

  it("견적을 지우면 그 견적의 견적서도 함께 지운다", () => {
    const confirmed = reducer(empty, {
      type: "confirmQuoteDocument",
      document,
      quote,
    });
    const deleted = reducer(confirmed, { type: "deleteQuote", id: "q-1" });
    expect(deleted.quoteDocuments).toHaveLength(0);
  });

  it("견적서 항목이 없던 예전 저장 데이터에서도 확정할 수 있다", () => {
    const legacy = { ...empty } as AppData;
    delete legacy.quoteDocuments;
    const next = reducer(legacy, {
      type: "confirmQuoteDocument",
      document,
      quote,
    });
    expect(next.quoteDocuments).toHaveLength(1);
  });
});
