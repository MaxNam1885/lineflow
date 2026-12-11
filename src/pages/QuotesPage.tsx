import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES } from "../types";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { quoteStage, type QuoteStage } from "../lib/quoteStage";
import { loadProfitRates } from "../lib/profitRates";
import { quoteProfitView } from "../lib/quoteProfit";
import { amountOf } from "../lib/quoteCosts";

/** 내가 할 일이 먼저, 그다음 늦어지는 것, 기다리는 것, 끝난 것 */
const order = (stage: QuoteStage) =>
  stage.current === -1 || stage.current === 5
    ? 3
    : stage.late
      ? 1
      : stage.waiting
        ? 2
        : 0;

export function QuotesPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  const rates = useMemo(() => loadProfitRates(window.localStorage), []);

  const rows = useMemo(() => {
    const keyword = search.trim();
    return data.quotes
      .map((quote) => {
        const request = (data.techRequests ?? []).find(
          (item) => item.quoteId === quote.id,
        );
        return {
          quote,
          request,
          stage: quoteStage(quote, request, today),
          customer:
            data.customers.find((item) => item.id === quote.customerId)?.name ??
            "",
        };
      })
      .filter(
        ({ quote, customer }) =>
          (showAll || IN_PROGRESS_STATUSES.includes(quote.status)) &&
          (!keyword ||
            customer.includes(keyword) ||
            quote.quoteNumber.includes(keyword)),
      )
      .sort(
        (a, b) =>
          order(a.stage) - order(b.stage) ||
          b.quote.updatedAt.localeCompare(a.quote.updatedAt),
      );
  }, [data, search, showAll, today]);
  const doneCount = data.quotes.filter(
    (quote) => !IN_PROGRESS_STATUSES.includes(quote.status),
  ).length;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input max-w-xs"
          placeholder="고객사 또는 견적번호 검색"
          aria-label="견적 검색"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(event) => setShowAll(event.target.checked)}
          />
          끝난 견적도 보기 ({doneCount}건)
        </label>
        <button
          className="btn-primary ml-auto"
          onClick={() => navigate("/quotes/new")}
        >
          + 견적 요청 등록
        </button>
      </div>
      <div className="surface-card mt-4 overflow-x-auto">
        <table className="data-table min-w-[640px]">
          <thead>
            <tr>
              <th>고객사</th>
              <th>회선</th>
              <th className="text-right">전체 월 회선료</th>
              <th className="text-right">공헌이익1 (약정 합계)</th>
              <th>지금 할 일</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const { quote, customer, stage } = row;
              // 견적 상세와 같은 함수로 계산한다.
              const profit = quoteProfitView(
                quote,
                row.request,
                rates,
                data.targetMargin,
              );
              const price = amountOf(quote, "monthlyPrice");
              return (
                <tr
                  key={quote.id}
                  onClick={() => navigate(`/quotes/${quote.id}`)}
                  data-interactive="true"
                >
                  <td>
                    <p className="font-semibold">{customer}</p>
                    <p className="text-xs text-slate-400">
                      {quote.quoteNumber}
                    </p>
                  </td>
                  <td>
                    {quote.productType} {quote.specification} ·{" "}
                    {quote.circuitCount}회선 · {quote.contractMonths}개월
                  </td>
                  <td className="text-right">
                    {price !== null ? (
                      won(price * quote.circuitCount)
                    ) : (
                      <span className="text-slate-400">미정</span>
                    )}
                  </td>
                  <td className="text-right">
                    {profit.result && (
                      <p
                        className={`font-semibold tabular-nums ${profit.result.contract.contribution1 < 0 ? "text-red-600" : ""}`}
                      >
                        {(
                          profit.result.contract.contribution1Rate * 100
                        ).toFixed(1)}
                        %
                      </p>
                    )}
                    <p className="flex flex-wrap justify-end gap-1">
                      {profit.flags.map((flag) => (
                        <span
                          key={flag.text}
                          className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${flag.tone === "red" ? "bg-red-50 text-red-700" : flag.tone === "orange" ? "bg-orange-50 text-orange-700" : "bg-slate-100 text-slate-600"}`}
                        >
                          {flag.text}
                        </span>
                      ))}
                    </p>
                  </td>
                  <td>
                    <Badge
                      tone={
                        stage.late
                          ? "red"
                          : stage.current === 5
                            ? "green"
                            : stage.waiting || stage.current === -1
                              ? "gray"
                              : "blue"
                      }
                    >
                      {stage.label}
                    </Badge>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  {search.trim()
                    ? "찾는 견적이 없습니다."
                    : "진행 중인 견적이 없습니다."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
