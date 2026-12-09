import { calculateProfit } from "./calculations";
import type { Quote, QuoteStatus } from "../types";

export function changeQuoteStatus(
  quote: Quote,
  nextStatus: QuoteStatus,
  reason: string,
  actor: string,
  changedAt: string,
): Quote {
  if (quote.status === nextStatus) return quote;
  return {
    ...quote,
    status: nextStatus,
    updatedAt: changedAt,
    statusHistory: [
      ...(quote.statusHistory ?? []),
      { from: quote.status, to: nextStatus, reason, actor, changedAt },
    ],
  };
}

export function compareQuotes(quotes: Quote[], targetMargin: number) {
  const baseline = quotes[0];
  if (!baseline) return [];
  const baselineProfit = calculateProfit({ ...baseline, targetMargin });
  return quotes.map((quote) => {
    const profit = calculateProfit({ ...quote, targetMargin });
    return {
      quote,
      profit,
      difference: {
        monthlyPrice: quote.monthlyPrice - baseline.monthlyPrice,
        expectedProfit: profit.expectedProfit - baselineProfit.expectedProfit,
        profitMargin:
          profit.profitMargin === null || baselineProfit.profitMargin === null
            ? null
            : Math.round(
                (profit.profitMargin - baselineProfit.profitMargin) * 10,
              ) / 10,
      },
    };
  });
}
