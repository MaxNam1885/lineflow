import { describe, expect, it } from "vitest";
import {
  filterPipeline,
  summarizePipeline,
  summarizeQuotes,
  summarizeSurveys,
  type PipelineRecord,
  type QuoteAnalysisRecord,
  type SurveyRecord,
} from "./demoAnalytics";

const pipeline: PipelineRecord[] = [
  {
    id: "p-1",
    month: "10월",
    customer_segment: "CDN",
    product: "전용회선",
    probability_pct: 50,
    amount_million_krw: 10,
    weighted_amount_million_krw: 5,
  },
  {
    id: "p-2",
    month: "11월",
    customer_segment: "게임",
    product: "IX",
    probability_pct: 80,
    amount_million_krw: 20,
    weighted_amount_million_krw: 16,
  },
];

describe("demo analytics", () => {
  it("파이프라인 필터는 모든 선택 조건을 함께 적용하고 합계를 다시 계산한다", () => {
    const result = filterPipeline(pipeline, {
      month: "11월",
      product: "IX",
      probability: "80",
    });

    expect(result).toHaveLength(1);
    expect(summarizePipeline(result)).toEqual({
      count: 1,
      amountMillionKrw: 20,
      weightedAmountMillionKrw: 16,
      probabilityCounts: { 30: 0, 50: 0, 80: 1 },
    });
  });

  it("견적 수주율은 진행중을 분모에서 제외하고 실주 사유를 집계한다", () => {
    const quotes: QuoteAnalysisRecord[] = [
      { id: "q-1", status: "수주", loss_reason_category: null },
      { id: "q-2", status: "실주", loss_reason_category: "가격" },
      { id: "q-3", status: "진행중", loss_reason_category: null },
    ];

    expect(summarizeQuotes(quotes)).toEqual({
      total: 3,
      statusCounts: { 진행중: 1, 수주: 1, 실주: 1 },
      winRate: 50,
      lossReasons: { 가격: 1 },
    });
  });

  it("실사 pending은 불가와 별도로 집계하며 모든 상태 합계가 전체와 같다", () => {
    const surveys: SurveyRecord[] = [
      { id: "s-1", feasibility_status: "pending" },
      { id: "s-2", feasibility_status: "conditional" },
      { id: "s-3", feasibility_status: "not_feasible" },
      { id: "s-4", feasibility_status: "feasible" },
    ];

    expect(summarizeSurveys(surveys)).toEqual({
      total: 4,
      statusCounts: {
        feasible: 1,
        conditional: 1,
        not_feasible: 1,
        pending: 1,
        on_hold: 0,
      },
    });
  });
});
