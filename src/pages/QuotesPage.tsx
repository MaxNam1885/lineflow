import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES } from "../types";
import { calculateProfit } from "../lib/calculations";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { listTechRequests } from "../lib/techRequest";

export function QuotesPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [showAll, setShowAll] = useState(false);

  // 견적마다 기술팀 요청이 어디까지 왔는지
  const techByQuote = useMemo(() => {
    const { rows } = listTechRequests(
      data.techRequests ?? [],
      data.quotes,
      data.customers,
      today,
    );
    return new Map(rows.map((row) => [row.quote.id, row]));
  }, [data, today]);

  const rows = useMemo(() => {
    const keyword = search.trim();
    return data.quotes
      .map((quote) => ({
        quote,
        customer:
          data.customers.find((item) => item.id === quote.customerId)?.name ??
          "",
      }))
      .filter(
        ({ quote, customer }) =>
          (showAll || IN_PROGRESS_STATUSES.includes(quote.status)) &&
          (!keyword ||
            customer.includes(keyword) ||
            quote.quoteNumber.includes(keyword)),
      )
      .sort((a, b) => b.quote.updatedAt.localeCompare(a.quote.updatedAt));
  }, [data, search, showAll]);
  const doneCount = data.quotes.filter(
    (quote) => !IN_PROGRESS_STATUSES.includes(quote.status),
  ).length;

  /** 지금 무엇을 기다리는지 한 칸으로 보여 준다 */
  const progress = (quoteId: string, status: string) => {
    const tech = techByQuote.get(quoteId);
    if (IN_PROGRESS_STATUSES.includes(status as never) && tech) {
      if (tech.state === "회신 지연")
        return <Badge tone="red">기술팀 회신 {tech.daysOverdue}일 지연</Badge>;
      if (tech.state === "회신 대기")
        return <Badge tone="orange">기술팀 회신 대기</Badge>;
    }
    return (
      <Badge
        tone={
          status === "수주"
            ? "green"
            : status === "실주" || status === "보류"
              ? "gray"
              : "blue"
        }
      >
        {status}
      </Badge>
    );
  };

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
              <th className="text-right">월 매출</th>
              <th className="text-right">이익률</th>
              <th>진행</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ quote, customer }) => {
              const profit = calculateProfit({
                ...quote,
                targetMargin: data.targetMargin,
              });
              const priced = quote.monthlyPrice > 0;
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
                    {priced ? (
                      won(quote.monthlyPrice * quote.circuitCount)
                    ) : (
                      <span className="text-slate-400">미정</span>
                    )}
                  </td>
                  <td
                    className={`text-right font-semibold ${profit.profitMargin !== null && profit.profitMargin < 0 ? "text-red-600" : ""}`}
                  >
                    {priced && profit.profitMargin !== null ? (
                      `${profit.profitMargin}%`
                    ) : (
                      <span className="font-normal text-slate-400">-</span>
                    )}
                  </td>
                  <td>{progress(quote.id, quote.status)}</td>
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
