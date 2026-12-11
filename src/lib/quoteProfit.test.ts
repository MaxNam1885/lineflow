import { describe, expect, it } from "vitest";
import { compareTerms, quoteProfitInput, quoteTermYears } from "./quoteProfit";
import { applyTechReply } from "./techRequest";
import { calculateProfitModel } from "./profitModel";
import { DEFAULT_PROFIT_RATES } from "./profitRates";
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
  monthlyCost: 100000,
  investmentCost: 0,
  status: "기술검토",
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

describe("투자비 회신을 전송·IP·선로로 나눠 받기", () => {
  it("세 금액의 합을 견적 투자비로 넣고 나눈 금액과 선로구분을 요청에 남긴다", () => {
    const applied = applyTechReply(
      quote,
      request,
      {
        result: "가능",
        investmentCost: 0,
        condition: "",
        breakdown: { transmission: 4000000, ip: 2000000, line: 30000000 },
        lineType: "가공",
      },
      "2026-12-12",
    );
    expect(applied.quote.investmentCost).toBe(36000000);
    expect(applied.request.investmentCost).toBe(36000000);
    expect(applied.request.investmentBreakdown).toEqual({
      transmission: 4000000,
      ip: 2000000,
      line: 30000000,
    });
    expect(applied.request.lineType).toBe("가공");
  });

  it("나눈 금액에 음수가 있으면 받지 않는다", () => {
    expect(() =>
      applyTechReply(
        quote,
        request,
        {
          result: "가능",
          investmentCost: 0,
          condition: "",
          breakdown: { transmission: -1, ip: 0, line: 100 },
        },
        "2026-12-12",
      ),
    ).toThrow(RangeError);
  });

  it("불가 회신이면 나눈 금액을 남기지 않는다", () => {
    const applied = applyTechReply(
      quote,
      request,
      {
        result: "불가",
        investmentCost: 0,
        condition: "구간 미구축",
        breakdown: { transmission: 1, ip: 1, line: 1 },
      },
      "2026-12-12",
    );
    expect(applied.request.investmentBreakdown).toBeUndefined();
    expect(applied.quote.investmentCost).toBe(0);
  });
});

describe("견적을 수익률 계산 조건으로 바꾸기", () => {
  it("선로는 선로 투자비로, 전송과 IP 는 장비 투자비로 넣는다", () => {
    const input = quoteProfitInput(quote, {
      ...request,
      status: "회신",
      result: "가능",
      investmentCost: 36000000,
      investmentBreakdown: {
        transmission: 4000000,
        ip: 2000000,
        line: 30000000,
      },
      lineType: "가공",
    });
    expect(input).toMatchObject({
      monthlyFee: 1500000,
      circuitCount: 2,
      lineInvestment: 30000000,
      equipmentInvestment: 6000000,
      lineType: "가공",
      annualLeaseCost: 100000 * 2 * 12,
    });
  });

  it("나눈 금액이 없는 예전 회신은 견적 투자비 전체를 선로 투자비로 본다", () => {
    const input = quoteProfitInput({ ...quote, investmentCost: 12000000 });
    expect(input.lineInvestment).toBe(12000000);
    expect(input.equipmentInvestment).toBe(0);
    expect(input.lineType).toBe("포설");
  });

  it("수익률 계산기에 같은 값을 직접 넣은 결과와 같다", () => {
    const input = quoteProfitInput(quote, {
      ...request,
      investmentBreakdown: {
        transmission: 4000000,
        ip: 2000000,
        line: 30000000,
      },
    });
    const viaQuote = calculateProfitModel(
      { ...input, contractYears: 3 },
      DEFAULT_PROFIT_RATES,
    );
    const direct = calculateProfitModel(
      {
        monthlyFee: 1500000,
        circuitCount: 2,
        contractYears: 3,
        lineInvestment: 30000000,
        equipmentInvestment: 6000000,
        lineType: "포설",
        annualLeaseCost: 2400000,
        newBuildKm: 0,
        poleCount: 0,
        annualInterconnect: 0,
        annualCommission: 0,
        annualOther: 0,
      },
      DEFAULT_PROFIT_RATES,
    );
    expect(viaQuote.contract).toEqual(direct.contract);
    expect(viaQuote.paybackMonths).toBe(direct.paybackMonths);
  });
});

describe("비교할 약정기간", () => {
  it("개월을 년으로 바꾸고 1~9년 안에 둔다", () => {
    expect(quoteTermYears({ ...quote, contractMonths: 36 })).toBe(3);
    expect(quoteTermYears({ ...quote, contractMonths: 6 })).toBe(1);
    expect(quoteTermYears({ ...quote, contractMonths: 240 })).toBe(9);
  });

  it("1·3·5년에 견적의 약정기간을 더해 순서대로 준다", () => {
    expect(compareTerms({ ...quote, contractMonths: 36 })).toEqual([1, 3, 5]);
    expect(compareTerms({ ...quote, contractMonths: 24 })).toEqual([
      1, 2, 3, 5,
    ]);
  });
});
