import { describe, expect, it } from "vitest";
import demoData from "../data/lineflow_demo.json";
import {
  filterPipeline,
  summarizePipeline,
  summarizeQuotes,
  summarizeSurveys,
  type PipelineRecord,
  type QuoteAnalysisRecord,
  type SurveyRecord,
} from "./demoAnalytics";

describe("synthetic demo data integration", () => {
  it("T01: 전체·필터 파이프라인 KPI가 제공 JSON과 일치한다", () => {
    const rows = demoData.tables.pipeline as PipelineRecord[];
    expect(summarizePipeline(rows)).toMatchObject({
      count: 28,
      amountMillionKrw: 1234.1,
      weightedAmountMillionKrw: 668.96,
    });
    expect(
      summarizePipeline(
        filterPipeline(rows, { month: "11월", product: "DCI" }),
      ),
    ).toMatchObject({
      count: 2,
      amountMillionKrw: 90.2,
      weightedAmountMillionKrw: 72.16,
    });
  });

  it("T02: 견적 상태 합계와 진행중 제외 수주율이 제공 JSON과 일치한다", () => {
    const summary = summarizeQuotes(
      demoData.tables.quotes as QuoteAnalysisRecord[],
    );
    expect(summary.statusCounts).toEqual({ 진행중: 9, 수주: 6, 실주: 7 });
    expect(summary.total).toBe(22);
    expect(summary.winRate).toBeCloseTo(46.153846, 5);
  });

  it("T03: 기술실사 pending·조건부가능·가능·불가의 합계가 전체와 일치한다", () => {
    const summary = summarizeSurveys(demoData.tables.surveys as SurveyRecord[]);
    expect(summary).toEqual({
      total: 26,
      statusCounts: {
        feasible: 10,
        conditional: 5,
        not_feasible: 6,
        pending: 5,
        on_hold: 0,
      },
    });
  });
});
