export type PipelineRecord = {
  id: string;
  month: string;
  customer_segment: string;
  product: string;
  probability_pct: number;
  amount_million_krw: number;
  weighted_amount_million_krw: number;
};

export type QuoteStatus = "진행중" | "수주" | "실주";
export type QuoteAnalysisRecord = {
  id: string;
  status: QuoteStatus;
  loss_reason_category: string | null;
};

export type FeasibilityStatus =
  "feasible" | "conditional" | "not_feasible" | "pending" | "on_hold";
export type SurveyRecord = {
  id: string;
  feasibility_status: FeasibilityStatus;
};

export type PipelineFilters = {
  month?: string;
  product?: string;
  customerSegment?: string;
  probability?: string;
};

export function filterPipeline<T extends PipelineRecord>(
  rows: T[],
  filters: PipelineFilters,
): T[] {
  return rows.filter(
    (row) =>
      (!filters.month || row.month === filters.month) &&
      (!filters.product || row.product === filters.product) &&
      (!filters.customerSegment ||
        row.customer_segment === filters.customerSegment) &&
      (!filters.probability ||
        row.probability_pct === Number(filters.probability)),
  );
}

export function summarizePipeline(rows: PipelineRecord[]) {
  const probabilityCounts: Record<30 | 50 | 80, number> = {
    30: 0,
    50: 0,
    80: 0,
  };
  for (const row of rows) {
    if (row.probability_pct in probabilityCounts) {
      probabilityCounts[row.probability_pct as 30 | 50 | 80] += 1;
    }
  }
  const roundToHundredth = (value: number) => Math.round(value * 100) / 100;
  return {
    count: rows.length,
    amountMillionKrw: roundToHundredth(
      rows.reduce((sum, row) => sum + row.amount_million_krw, 0),
    ),
    weightedAmountMillionKrw: roundToHundredth(
      rows.reduce((sum, row) => sum + row.weighted_amount_million_krw, 0),
    ),
    probabilityCounts,
  };
}

export function summarizeQuotes(rows: QuoteAnalysisRecord[]) {
  const statusCounts: Record<QuoteStatus, number> = {
    진행중: 0,
    수주: 0,
    실주: 0,
  };
  const lossReasons: Record<string, number> = {};
  for (const row of rows) {
    statusCounts[row.status] += 1;
    if (row.status === "실주" && row.loss_reason_category) {
      lossReasons[row.loss_reason_category] =
        (lossReasons[row.loss_reason_category] ?? 0) + 1;
    }
  }
  const closed = statusCounts.수주 + statusCounts.실주;
  return {
    total: rows.length,
    statusCounts,
    winRate: closed ? (statusCounts.수주 / closed) * 100 : null,
    lossReasons,
  };
}

export function summarizeSurveys(rows: SurveyRecord[]) {
  const statusCounts: Record<FeasibilityStatus, number> = {
    feasible: 0,
    conditional: 0,
    not_feasible: 0,
    pending: 0,
    on_hold: 0,
  };
  for (const row of rows) statusCounts[row.feasibility_status] += 1;
  return { total: rows.length, statusCounts };
}
