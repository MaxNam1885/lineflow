import { describe, expect, it } from "vitest";
import { amountOf, costBasis, simpleProfit, withAmounts } from "./quoteCosts";
import type { Quote, TechRequest } from "../types";

const base: Quote = {
  id: "q-1",
  quoteNumber: "Q-2026-900",
  customerId: "c-1",
  productType: "전용회선",
  parentAddress: "서울시 가상구 중심로 1",
  childAddress: "경기도 샘플시 연결로 2",
  specification: "1G",
  circuitCount: 1,
  contractMonths: 36,
  monthlyPrice: 0,
  monthlyCost: 0,
  investmentCost: 0,
  status: "기술검토",
  quoteDate: "2026-12-10",
  lastContactDate: "",
  nextFollowUpDate: "",
  memo: "",
  createdAt: "2026-12-10",
  updatedAt: "2026-12-10",
};
const replied: TechRequest = {
  id: "t-1",
  quoteId: "q-1",
  requestedAt: "2026-12-10",
  dueDate: "2026-12-13",
  delivery: "메일 창",
  status: "회신",
  result: "가능",
  investmentCost: 0,
};

describe("빈칸과 0원 구분", () => {
  it("빈칸으로 저장하면 미입력이고, 0을 넣으면 0원이다", () => {
    const blank = withAmounts(base, {
      monthlyPrice: 1100000,
      monthlyCost: null,
      investmentCost: null,
    });
    expect(amountOf(blank, "monthlyPrice")).toBe(1100000);
    expect(amountOf(blank, "monthlyCost")).toBeNull();
    expect(amountOf(blank, "investmentCost")).toBeNull();

    const zero = withAmounts(base, {
      monthlyPrice: 1100000,
      monthlyCost: 0,
      investmentCost: 0,
    });
    expect(amountOf(zero, "monthlyCost")).toBe(0);
    expect(amountOf(zero, "investmentCost")).toBe(0);
  });

  it("저장했다가 다시 읽어도 구분이 남는다", () => {
    const saved = JSON.parse(
      JSON.stringify(
        withAmounts(base, {
          monthlyPrice: 1100000,
          monthlyCost: 0,
          investmentCost: null,
        }),
      ),
    ) as Quote;
    expect(amountOf(saved, "monthlyCost")).toBe(0);
    expect(amountOf(saved, "investmentCost")).toBeNull();
  });

  it("빈칸으로 바꿔도 예전에 저장된 숫자는 지우지 않는다", () => {
    const old = { ...base, monthlyCost: 250000 };
    const next = withAmounts(old, {
      monthlyPrice: null,
      monthlyCost: null,
      investmentCost: null,
    });
    expect(next.monthlyCost).toBe(250000);
    expect(amountOf(next, "monthlyCost")).toBeNull();
  });

  it("입력 이력이 없는 예전 견적: 0이 아닌 값은 그대로 쓰고 0은 미입력으로 본다", () => {
    const legacy = { ...base, monthlyPrice: 700000, monthlyCost: 330000 };
    expect(amountOf(legacy, "monthlyCost")).toBe(330000);
    expect(amountOf(legacy, "investmentCost")).toBeNull();
  });

  it("예전 견적의 투자비 0원도 기술팀이 회신한 값이면 0원으로 본다", () => {
    expect(amountOf(base, "investmentCost", replied)).toBe(0);
    expect(
      amountOf(base, "investmentCost", { ...replied, result: "불가" }),
    ).toBeNull();
  });
});

describe("수익률을 무엇으로 계산했는지", () => {
  const priced = { ...base, monthlyPrice: 1100000 };
  it("원가나 투자비가 비어 있으면 원가 미정이고 빠진 항목을 알려 준다", () => {
    expect(costBasis(priced, undefined)).toMatchObject({
      basis: "원가 미정",
      missing: ["회선당 월 원가", "일회성 투자비"],
    });
  });

  it("직접 넣은 비용으로 회신 전에 계산하면 추정이다", () => {
    const estimated = withAmounts(priced, {
      monthlyPrice: 1100000,
      monthlyCost: 300000,
      investmentCost: 5000000,
    });
    expect(costBasis(estimated, undefined).basis).toBe("추정");
    expect(
      costBasis(estimated, { ...replied, status: "요청", result: undefined })
        .basis,
    ).toBe("추정");
  });

  it("기술팀 회신을 반영했으면 어떤 투자비인지 알려 준다", () => {
    const applied = withAmounts(priced, {
      monthlyPrice: 1100000,
      monthlyCost: 300000,
      investmentCost: 36000000,
    });
    const result = costBasis(applied, {
      ...replied,
      investmentCost: 36000000,
      repliedAt: "2026-12-12",
    });
    expect(result.basis).toBe("기술팀 회신 반영");
    expect(result.note).toContain("36,000,000원");
    expect(result.note).toContain("2026-12-12");
  });

  it("회신을 받았어도 월 원가가 비어 있으면 원가 미정이다", () => {
    const applied = withAmounts(priced, {
      monthlyPrice: 1100000,
      monthlyCost: null,
      investmentCost: 36000000,
    });
    expect(costBasis(applied, replied)).toMatchObject({
      basis: "원가 미정",
      missing: ["회선당 월 원가"],
    });
  });

  it("입력 이력이 없는 예전 견적이 이미 제출됐으면 기존 값으로 본다", () => {
    const legacy: Quote = {
      ...base,
      status: "견적제출",
      monthlyPrice: 700000,
      monthlyCost: 330000,
      investmentCost: 1000000,
    };
    expect(costBasis(legacy, undefined).basis).toBe("기존 값");
  });
});

describe("간이 손익", () => {
  const input = {
    circuitCount: 1,
    contractMonths: 36,
    targetMargin: 30,
  };

  it("1회선 36개월 월 110만 원, 원가·투자비 빈칸이면 매출만 나오고 이익률은 원가 미정이다", () => {
    const result = simpleProfit({
      ...input,
      monthlyPrice: 1100000,
      monthlyCost: null,
      investmentCost: null,
    });
    expect(result.revenue).toBe(39600000);
    expect(result.totalCost).toBeNull();
    expect(result.margin).toBeNull();
    expect(result.marginText).toBe("원가 미정");
    expect(result.paybackText).toBe("투자비 미입력");
  });

  it("원가와 투자비에 0원을 넣으면 두 값을 반영해 계산한다", () => {
    const result = simpleProfit({
      ...input,
      monthlyPrice: 1100000,
      monthlyCost: 0,
      investmentCost: 0,
    });
    expect(result.totalCost).toBe(0);
    expect(result.margin).toBe(100);
    expect(result.marginText).toBe("100%");
    expect(result.paybackText).toBe("투자비 없음 (0원)");
  });

  it("투자비만 비어 있어도 이익률을 내지 않는다", () => {
    const result = simpleProfit({
      ...input,
      monthlyPrice: 1100000,
      monthlyCost: 300000,
      investmentCost: null,
    });
    expect(result.marginText).toBe("원가 미정");
  });

  it("회선료가 비어 있으면 매출도 내지 않는다", () => {
    const result = simpleProfit({
      ...input,
      monthlyPrice: null,
      monthlyCost: 300000,
      investmentCost: 0,
    });
    expect(result.revenue).toBeNull();
    expect(result.marginText).toBe("회선료 미정");
  });

  it("회선 수를 매출과 월 원가에 한 번씩만 곱하고 투자비에는 곱하지 않는다", () => {
    const result = simpleProfit({
      circuitCount: 2,
      contractMonths: 12,
      targetMargin: 30,
      monthlyPrice: 1000000,
      monthlyCost: 400000,
      investmentCost: 6000000,
    });
    expect(result.revenue).toBe(24000000);
    expect(result.totalCost).toBe(400000 * 2 * 12 + 6000000);
    expect(result.paybackMonths).toBe(5);
  });

  it("남는 돈이 없으면 회수 불가, 약정보다 길면 약정 내 회수 불가다", () => {
    expect(
      simpleProfit({
        ...input,
        monthlyPrice: 300000,
        monthlyCost: 300000,
        investmentCost: 1000000,
      }).paybackText,
    ).toBe("회수 불가");
    expect(
      simpleProfit({
        ...input,
        monthlyPrice: 400000,
        monthlyCost: 300000,
        investmentCost: 8000000,
      }).paybackText,
    ).toBe("80개월 (약정 내 회수 불가)");
  });

  it("회선 수나 약정기간이 맞지 않으면 계산하지 않는다", () => {
    const result = simpleProfit({
      circuitCount: 0,
      contractMonths: 36,
      targetMargin: 30,
      monthlyPrice: 1000000,
      monthlyCost: 0,
      investmentCost: 0,
    });
    expect(result.revenue).toBeNull();
    expect(result.marginText).toBe("계산 불가");
  });
});
