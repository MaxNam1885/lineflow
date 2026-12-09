import { describe, expect, it } from "vitest";
import {
  applyTechReply,
  buildTechRequestMail,
  createTechRequest,
  listTechRequests,
} from "./techRequest";
import { loadData } from "./storage";
import { createSampleData } from "./sampleData";
import type { Quote, TechRequest } from "../types";

const quote: Quote = {
  id: "q-1",
  quoteNumber: "Q-2026-013",
  customerId: "c-1",
  productType: "전용회선",
  parentAddress: "서울시 가상구 중심로 1",
  childAddress: "경기도 샘플시 연결로 2",
  specification: "1G",
  circuitCount: 2,
  contractMonths: 36,
  monthlyPrice: 1500000,
  monthlyCost: 900000,
  investmentCost: 0,
  status: "견적요청",
  quoteDate: "2026-12-10",
  lastContactDate: "",
  nextFollowUpDate: "",
  memo: "",
  createdAt: "2026-12-10",
  updatedAt: "2026-12-10",
};
const request: TechRequest = {
  id: "t-1",
  quoteId: "q-1",
  requestedAt: "2026-12-10",
  dueDate: "2026-12-13",
  delivery: "미발송",
  status: "요청",
};

describe("기술팀 투자비 요청", () => {
  it("요청일과 3일 뒤 회신 희망일로 미발송 요청을 만든다", () => {
    expect(createTechRequest(quote, [], "2026-12-10", "t-1")).toEqual(request);
  });

  it("같은 견적의 요청이 이미 있으면 만들지 않는다", () => {
    expect(createTechRequest(quote, [request], "2026-12-11", "t-2")).toBeNull();
  });

  it("메일 제목과 본문에 견적 조건이 들어간다", () => {
    const mail = buildTechRequestMail(quote, "가상넷솔루션", request);
    expect(mail.subject).toBe(
      "[투자비 요청] 가상넷솔루션 전용회선 1G 2회선 (Q-2026-013)",
    );
    for (const part of [
      "고객사: 가상넷솔루션",
      "상품: 전용회선",
      "규격: 1G",
      "회선 수: 2회선",
      "상위국: 서울시 가상구 중심로 1",
      "하위국: 경기도 샘플시 연결로 2",
      "약정기간: 36개월",
      "회신 희망일: 2026-12-13",
    ])
      expect(mail.body).toContain(part);
  });
});

describe("기술팀 회신 반영", () => {
  it("가능 회신이면 투자비를 견적에 넣고 요청을 회신 상태로 바꾼다", () => {
    const result = applyTechReply(
      quote,
      request,
      { result: "가능", investmentCost: 12000000, condition: "" },
      "2026-12-12",
    );
    expect(result.quote.investmentCost).toBe(12000000);
    expect(result.quote.updatedAt).toBe("2026-12-12");
    expect(result.request).toEqual({
      ...request,
      status: "회신",
      repliedAt: "2026-12-12",
      result: "가능",
      investmentCost: 12000000,
      condition: "",
    });
  });

  it("조건부가능 회신은 조건을 함께 남긴다", () => {
    const result = applyTechReply(
      quote,
      request,
      {
        result: "조건부가능",
        investmentCost: 8000000,
        condition: "관로 신설 필요",
      },
      "2026-12-12",
    );
    expect(result.request.condition).toBe("관로 신설 필요");
    expect(result.quote.investmentCost).toBe(8000000);
  });

  it("불가 회신이면 견적의 투자비는 그대로 두고 결과만 남긴다", () => {
    const result = applyTechReply(
      { ...quote, investmentCost: 500000 },
      request,
      { result: "불가", investmentCost: 0, condition: "구간 미구축" },
      "2026-12-12",
    );
    expect(result.quote.investmentCost).toBe(500000);
    expect(result.request.result).toBe("불가");
    expect(result.request.investmentCost).toBeUndefined();
  });

  it("음수, NaN, 무한대 투자비는 받지 않는다", () => {
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() =>
        applyTechReply(
          quote,
          request,
          { result: "가능", investmentCost: bad, condition: "" },
          "2026-12-12",
        ),
      ).toThrow(RangeError);
  });
});

it("투자비 요청이 없는 예전 저장 데이터를 불러오면 빈 목록이 된다", () => {
  const old = JSON.stringify({
    customers: [],
    quotes: [],
    circuits: [],
    targetMargin: 30,
  });
  const result = loadData(
    { getItem: () => old, setItem: () => undefined },
    "2026-12-10",
  );
  expect(result.data.techRequests).toEqual([]);
});

describe("기술팀 요청 현황", () => {
  const requests: TechRequest[] = [
    { ...request, id: "a", quoteId: "q-1", dueDate: "2026-12-13" },
    { ...request, id: "b", quoteId: "q-2", dueDate: "2026-12-09" },
    {
      ...request,
      id: "c",
      quoteId: "q-3",
      status: "회신",
      result: "가능",
      repliedAt: "2026-12-11",
    },
    { ...request, id: "d", quoteId: "없는견적" },
  ];
  const quotes = [
    quote,
    { ...quote, id: "q-2", quoteNumber: "Q-2026-014" },
    { ...quote, id: "q-3", quoteNumber: "Q-2026-015" },
  ];
  const customers = [
    { id: "c-1", name: "가상넷솔루션", industry: "", memo: "", createdAt: "" },
  ];

  it("지연, 대기, 회신 순서로 정렬하고 견적이 없는 요청은 뺀다", () => {
    const view = listTechRequests(requests, quotes, customers, "2026-12-10");
    expect(view.rows.map((row) => [row.request.id, row.state])).toEqual([
      ["b", "회신 지연"],
      ["a", "회신 대기"],
      ["c", "회신 완료"],
    ]);
    expect(view.rows[0].customerName).toBe("가상넷솔루션");
    expect(view.rows[0].daysOverdue).toBe(1);
    expect(view.counts).toEqual({ waiting: 1, overdue: 1, replied: 1 });
  });

  it("회신 희망일 당일은 지연이 아니다", () => {
    const view = listTechRequests(
      [{ ...request, dueDate: "2026-12-10" }],
      quotes,
      customers,
      "2026-12-10",
    );
    expect(view.rows[0].state).toBe("회신 대기");
  });

  it("샘플 데이터에 대기, 지연, 회신 요청이 모두 들어 있다", () => {
    const data = createSampleData("2026-12-10");
    const view = listTechRequests(
      data.techRequests ?? [],
      data.quotes,
      data.customers,
      "2026-12-10",
    );
    expect(view.counts.waiting).toBeGreaterThan(0);
    expect(view.counts.overdue).toBeGreaterThan(0);
    expect(view.counts.replied).toBeGreaterThan(0);
    // 기술검토 단계의 견적은 모두 요청이 있어야 한다.
    for (const item of data.quotes.filter((q) => q.status === "기술검토"))
      expect(view.rows.some((row) => row.quote.id === item.id)).toBe(true);
  });
});
