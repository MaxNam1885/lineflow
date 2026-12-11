import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { OptionalMoneyInput, won } from "./MoneyInput";
import type { ProfitModelResult } from "../lib/profitModel";
import { DEFAULT_PROFIT_RATES, loadProfitRates } from "../lib/profitRates";
import {
  compareTerms,
  paybackText,
  quoteProfitView,
  type QuoteProfitView,
} from "../lib/quoteProfit";
import { amountsOf, withAmounts } from "../lib/quoteCosts";
import type { Quote, TechRequest } from "../types";

const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;

/**
 * 견적 화면 안의 수익률. 견적 목록·수익률 계산기와 같은 계산(quoteProfitView → profitModel)을 쓴다.
 * 월 회선료와 월 원가를 바꿔 보고, 버튼으로 견적에 저장한다.
 */
export function QuoteProfitPanel({
  quote,
  request,
  actionLabel,
  alwaysShowAction,
  onAction,
  scopeNote,
}: {
  /** 여러 구간 요청일 때: 지금 계산하는 구간·가격안·통화. 있으면 회선료는 구간 표에서만 고친다. */
  scopeNote?: string;
  quote: Quote;
  request?: TechRequest;
  /** 이 단계의 하나뿐인 버튼. 정한 금액을 넣은 견적을 넘겨준다. */
  actionLabel: string;
  /** 금액을 바꾸지 않아도 버튼을 보일지 */
  alwaysShowAction: boolean;
  onAction: (quote: Quote) => void;
}) {
  const { data } = useApp();
  const saved = amountsOf(quote, request);
  const [price, setPrice] = useState(saved.monthlyPrice);
  const [cost, setCost] = useState(saved.monthlyCost);
  const rates = useMemo(() => loadProfitRates(window.localStorage), []);
  const usingDefaults =
    JSON.stringify(rates) === JSON.stringify(DEFAULT_PROFIT_RATES);
  const draft = withAmounts(quote, { monthlyPrice: price, monthlyCost: cost });
  const changed = price !== saved.monthlyPrice || cost !== saved.monthlyCost;
  const quoteTerm = quote.contractMonths;
  // 1·3·5년에 이 견적의 약정기간을 더해 나란히 본다.
  const terms = compareTerms(quote).map((years) => years * 12);
  const views = terms.map((months) => ({
    months,
    view: quoteProfitView(
      { ...draft, contractMonths: months },
      request,
      rates,
      data.targetMargin,
    ),
  }));
  const own = views.find((entry) => entry.months === quoteTerm)?.view;

  const cell = (
    view: QuoteProfitView,
    pick: (result: ProfitModelResult) => { value: number; rate?: number },
  ) => {
    if (!view.result)
      return <span className="font-normal text-slate-400">{view.basis}</span>;
    const { value, rate } = pick(view.result);
    return (
      <span className={value < 0 ? "text-red-600" : ""}>
        {won(Math.round(value))}
        {rate !== undefined && (
          <span className="block text-[11px] font-semibold opacity-80">
            {percent(rate)}
          </span>
        )}
      </span>
    );
  };
  const rows: Array<{
    label: string;
    note?: string;
    strong?: boolean;
    render: (view: QuoteProfitView, months: number) => React.ReactNode;
  }> = [
    {
      label: "매출",
      render: (view) =>
        view.revenue === null ? (
          <span className="text-slate-400">회선료 미정</span>
        ) : (
          won(view.revenue)
        ),
    },
    {
      label: "공헌이익1",
      note: "매출 − 직접비",
      strong: true,
      render: (view) =>
        cell(view, (r) => ({
          value: r.contract.contribution1,
          rate: r.contract.contribution1Rate,
        })),
    },
    {
      label: "공헌이익2",
      note: "공헌이익1 − 간접비",
      strong: true,
      render: (view) =>
        cell(view, (r) => ({
          value: r.contract.contribution2,
          rate: r.contract.contribution2Rate,
        })),
    },
    {
      label: "투자수익",
      note: "공헌이익2 − 지급이자",
      render: (view) =>
        cell(view, (r) => ({
          value: r.contract.investmentProfit,
          rate: r.contract.investmentProfitRate,
        })),
    },
    {
      label: "투자회수기간",
      strong: true,
      render: (view, months) => {
        if (!view.result)
          return (
            <span className="font-normal text-slate-400">
              {saved.investmentCost === null ? "투자비 미입력" : view.basis}
            </span>
          );
        const text = paybackText(view.result, months);
        return (
          <span className={/불가/.test(text) ? "text-red-600" : ""}>
            {text}
          </span>
        );
      },
    },
  ];

  return (
    <>
      {own && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {own.flags.map((flag) => (
            <span
              key={flag.text}
              className={`rounded px-2 py-0.5 text-xs font-bold ${flag.tone === "red" ? "bg-red-50 text-red-700" : flag.tone === "orange" ? "bg-orange-50 text-orange-700" : "bg-slate-100 text-slate-600"}`}
            >
              {flag.text}
            </span>
          ))}
          <span className="text-slate-600">{own.note}</span>
        </div>
      )}
      {scopeNote && (
        <p className="mt-3 rounded-lg bg-teal-50 px-3 py-2 text-[13px] text-teal-900">
          지금 계산하는 구성: <b>{scopeNote}</b>. 월 요금은 고른 구간의
          합계이고, 위 “가격안 비교” 표에서 고칩니다. 다른 가격안의 금액은 들어
          있지 않습니다.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="w-44">
          <span className="label">
            {scopeNote ? "고른 구성의 월 요금 합계" : "회선당 월 회선료"}
          </span>
          <OptionalMoneyInput
            aria-label="회선당 월 회선료"
            value={price}
            onChange={setPrice}
            disabled={Boolean(scopeNote)}
          />
        </label>
        <label className="w-44">
          <span className="label">회선당 월 원가 (임차료)</span>
          <OptionalMoneyInput
            aria-label="회선당 월 원가"
            value={cost}
            onChange={setCost}
          />
        </label>
        <div className="pb-2 text-sm text-slate-600">
          일회성 투자비{" "}
          <b>
            {saved.investmentCost === null
              ? "미입력"
              : won(saved.investmentCost)}
          </b>
          <span className="ml-2 text-slate-400">
            {quote.circuitCount}회선 · 약정 {quoteTerm}개월
          </span>
        </div>
        {price !== null && (alwaysShowAction || changed) && (
          <button className="btn-primary" onClick={() => onAction(draft)}>
            {actionLabel}
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-400">
        비용이 없으면 0을 넣습니다. 빈칸은 아직 모르는 값입니다.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="data-table min-w-[520px] [&_td]:px-3 [&_th]:px-3">
          <thead>
            <tr>
              <th>구분 (약정기간 합계)</th>
              {terms.map((months) => (
                <th key={months} className="text-right">
                  {months}개월
                  {months === quoteTerm && (
                    <span className="ml-1 text-signal">· 이 견적</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td className="whitespace-nowrap">
                  <span className={row.strong ? "font-bold" : ""}>
                    {row.label}
                  </span>
                  {row.note && (
                    <span className="block text-[11px] text-slate-500">
                      {row.note}
                    </span>
                  )}
                </td>
                {views.map(({ months, view }) => (
                  <td
                    key={months}
                    className={`whitespace-nowrap text-right tabular-nums ${row.strong ? "font-bold" : ""} ${months === quoteTerm ? "bg-teal-50/60" : ""}`}
                  >
                    {row.render(view, months)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        목표 이익률 {data.targetMargin}%는 공헌이익1 비율과 비교합니다.{" "}
        {usingDefaults
          ? "간접비 배부율·이자율은 회사 기준이 설정되지 않은 처음 값(임의)입니다. "
          : "이 브라우저에 저장한 회사 기준값으로 계산했습니다. "}
        <Link
          to="/simulator"
          className="font-semibold text-sage-600 hover:underline"
        >
          수익률 계산기에서 기준값 바꾸기
        </Link>
      </p>
    </>
  );
}
