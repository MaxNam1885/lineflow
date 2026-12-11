import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MoneyInput, won } from "./MoneyInput";
import {
  calculateProfitModel,
  type ProfitModelResult,
} from "../lib/profitModel";
import { DEFAULT_PROFIT_RATES, loadProfitRates } from "../lib/profitRates";
import {
  compareTerms,
  quoteProfitInput,
  quoteTermYears,
} from "../lib/quoteProfit";
import type { Quote, TechRequest } from "../types";

const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;

function payback(result: ProfitModelResult, term: number) {
  if (result.totalInvestment <= 0) return "투자비 없음";
  if (result.paybackMonths === null) return "회수불가";
  return `${result.paybackMonths}개월${result.paybackMonths > term * 12 ? " (약정 넘김)" : ""}`;
}

/**
 * 견적 화면 안의 수익률. 수익률 계산기와 같은 계산(profitModel)을 쓴다.
 * 월 회선료를 바꿔 보고, 마음에 들면 견적에 저장한다.
 */
export function QuoteProfitPanel({
  quote,
  request,
  actionLabel,
  alwaysShowAction,
  onAction,
}: {
  quote: Quote;
  request?: TechRequest;
  /** 이 단계의 하나뿐인 버튼. 정한 월 회선료를 넘겨준다. */
  actionLabel: string;
  /** 금액을 바꾸지 않아도 버튼을 보일지 */
  alwaysShowAction: boolean;
  onAction: (price: number) => void;
}) {
  const [price, setPrice] = useState(quote.monthlyPrice);
  const rates = useMemo(() => loadProfitRates(window.localStorage), []);
  const usingDefaults =
    JSON.stringify(rates) === JSON.stringify(DEFAULT_PROFIT_RATES);
  const terms = compareTerms(quote);
  const quoteTerm = quoteTermYears(quote);
  const replied = request?.status === "회신" && request.result !== "불가";

  const results = useMemo(() => {
    if (price <= 0) return null;
    try {
      const input = quoteProfitInput(
        { ...quote, monthlyPrice: price },
        request,
      );
      return terms.map((term) => ({
        term,
        result: calculateProfitModel({ ...input, contractYears: term }, rates),
      }));
    } catch {
      return null;
    }
    // terms 는 quote 에서 나온다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, request, price, rates]);

  const rows: Array<{
    label: string;
    strong?: boolean;
    value: (result: ProfitModelResult, term: number) => string;
    rate?: (result: ProfitModelResult) => number;
    negative?: (result: ProfitModelResult) => boolean;
  }> = [
    { label: "매출", value: (r) => won(Math.round(r.contract.revenue)) },
    {
      label: "공헌이익1",
      strong: true,
      value: (r) => won(Math.round(r.contract.contribution1)),
      rate: (r) => r.contract.contribution1Rate,
      negative: (r) => r.contract.contribution1 < 0,
    },
    {
      label: "공헌이익2",
      strong: true,
      value: (r) => won(Math.round(r.contract.contribution2)),
      rate: (r) => r.contract.contribution2Rate,
      negative: (r) => r.contract.contribution2 < 0,
    },
    {
      label: "투자수익",
      value: (r) => won(Math.round(r.contract.investmentProfit)),
      rate: (r) => r.contract.investmentProfitRate,
      negative: (r) => r.contract.investmentProfit < 0,
    },
    {
      label: "투자회수기간",
      strong: true,
      value: payback,
      negative: (r) =>
        r.totalInvestment > 0 &&
        (r.paybackMonths === null || r.paybackMonths > quoteTerm * 12),
    },
  ];

  return (
    <>
      <p className="text-sm text-slate-500">
        {replied
          ? `회신받은 투자비 ${won(quote.investmentCost)}으로 계산했습니다.`
          : "아직 투자비 회신 전입니다. 지금 견적에 적힌 투자비로 계산한 값이라 회신 뒤 달라집니다."}
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="w-48">
          <span className="label">회선당 월 회선료</span>
          <MoneyInput
            aria-label="회선당 월 회선료"
            value={price}
            onChange={setPrice}
          />
        </label>
        {price > 0 && (alwaysShowAction || price !== quote.monthlyPrice) && (
          <button className="btn-primary" onClick={() => onAction(price)}>
            {actionLabel}
          </button>
        )}
      </div>
      {results ? (
        <div className="mt-4 overflow-x-auto">
          <table className="data-table min-w-[520px] [&_td]:px-3 [&_th]:px-3">
            <thead>
              <tr>
                <th>구분</th>
                {terms.map((term) => (
                  <th key={term} className="text-right">
                    약정 {term}년
                    {term === quoteTerm && (
                      <span className="ml-1 text-signal">· 이 견적</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <td
                    className={`whitespace-nowrap ${row.strong ? "font-bold" : ""}`}
                  >
                    {row.label}
                  </td>
                  {results.map(({ term, result }) => (
                    <td
                      key={term}
                      className={`whitespace-nowrap text-right tabular-nums ${row.strong ? "font-bold" : ""} ${row.negative?.(result) ? "text-red-600" : ""} ${term === quoteTerm ? "bg-burgundy-50/60" : ""}`}
                    >
                      {row.value(result, term)}
                      {row.rate && (
                        <span className="block text-[11px] font-semibold opacity-80">
                          {percent(row.rate(result))}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-500">
          월 회선료를 넣으면 약정기간별 수익률이 나옵니다.
        </p>
      )}
      <p className="mt-3 text-xs text-slate-500">
        {usingDefaults
          ? "간접비 배부율·이자율이 처음 값(임의)입니다. 실제 기준과 다릅니다. "
          : "이 브라우저에 저장한 회사 기준값으로 계산했습니다. "}
        <Link
          to="/simulator"
          className="font-semibold text-steel-600 hover:underline"
        >
          수익률 계산기에서 기준값 바꾸기
        </Link>
      </p>
    </>
  );
}
