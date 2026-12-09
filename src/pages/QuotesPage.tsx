import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES, PRODUCT_TYPES, QUOTE_STATUSES } from "../types";
import { calculateProfit } from "../lib/calculations";
import { isOverdueFollowUp } from "../lib/date";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { compareQuotes } from "../lib/quoteManagement";

const tone = (status: string) =>
  status === "수주"
    ? "green"
    : status === "실주" || status === "보류"
      ? "gray"
      : ("blue" as const);

export function QuotesPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const quick = new URLSearchParams(useLocation().search).get("quick") ?? "";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [product, setProduct] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const rows = useMemo(
    () =>
      data.quotes
        .filter((quote) => {
          const customer =
            data.customers.find((item) => item.id === quote.customerId)?.name ??
            "";
          return (
            (!search ||
              customer.includes(search) ||
              quote.quoteNumber.includes(search)) &&
            (!status || quote.status === status) &&
            (!product || quote.productType === product) &&
            (quick !== "active" ||
              IN_PROGRESS_STATUSES.includes(quote.status)) &&
            (quick !== "overdue" ||
              isOverdueFollowUp(quote.status, quote.nextFollowUpDate, today))
          );
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [data, search, status, product, quick, today],
  );
  const comparison = compareQuotes(
    data.quotes.filter((quote) => selected.includes(quote.id)),
    data.targetMargin,
  );
  const comparisonRows: Array<
    [string, (item: (typeof comparison)[number]) => string]
  > = [
    [
      "상품·규격",
      (item) => `${item.quote.productType} · ${item.quote.specification}`,
    ],
    ["회선 수", (item) => `${item.quote.circuitCount}회선`],
    ["약정", (item) => `${item.quote.contractMonths}개월`],
    ["월 회선료", (item) => won(item.quote.monthlyPrice)],
    ["월 원가", (item) => won(item.quote.monthlyCost)],
    ["투자비", (item) => won(item.quote.investmentCost)],
    ["총매출", (item) => won(item.profit.totalRevenue)],
    ["총원가", (item) => won(item.profit.totalCost)],
    ["예상 이익", (item) => won(item.profit.expectedProfit)],
    [
      "이익률",
      (item) =>
        `${item.profit.profitMargin ?? "-"}% (${item.difference.profitMargin === null ? "-" : `${item.difference.profitMargin > 0 ? "+" : ""}${item.difference.profitMargin}%p`})`,
    ],
    [
      "투자비 회수",
      (item) =>
        item.profit.paybackMonths === null
          ? "회수 불가"
          : `${item.profit.paybackMonths}개월`,
    ],
  ];
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : current.length >= 3
          ? current
          : [...current, id],
    );
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">quotation management</p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight">
            견적 관리
          </h3>
        </div>
        <button className="btn-primary" onClick={() => navigate("/quotes/new")}>
          + 신규 견적 등록
        </button>
      </div>
      <div className="surface-card mt-6 flex flex-wrap items-center gap-3 p-4">
        <input
          className="input max-w-sm"
          placeholder="고객사 또는 견적번호 검색"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <select
          className="input w-36"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">전체 상태</option>
          {QUOTE_STATUSES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <select
          className="input w-40"
          value={product}
          onChange={(event) => setProduct(event.target.value)}
        >
          <option value="">전체 상품</option>
          {PRODUCT_TYPES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
        <button
          className={`btn-secondary ${quick === "active" ? "border-signal text-signal" : ""}`}
          onClick={() => navigate("/quotes?quick=active")}
        >
          진행 중
        </button>
        <button
          className={`btn-secondary ${quick === "overdue" ? "border-red-500 text-red-700" : ""}`}
          onClick={() => navigate("/quotes?quick=overdue")}
        >
          추적 지연
        </button>
        <button
          className="text-sm text-slate-500"
          onClick={() => navigate("/quotes")}
        >
          초기화
        </button>
      </div>
      <div className="surface-card mt-5 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th className="px-4 py-3">비교</th>
              <th>견적번호</th>
              <th>고객사</th>
              <th>상품</th>
              <th>규격·회선 수</th>
              <th>약정</th>
              <th className="text-right">월 매출 합계</th>
              <th className="text-right">이익률</th>
              <th>상태</th>
              <th>다음 추적일</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((quote) => {
              const profit = calculateProfit({
                ...quote,
                targetMargin: data.targetMargin,
              });
              const overdue = isOverdueFollowUp(
                quote.status,
                quote.nextFollowUpDate,
                today,
              );
              return (
                <tr
                  key={quote.id}
                  onClick={() => navigate(`/quotes/${quote.id}`)}
                  data-interactive="true"
                >
                  <td
                    className="px-4"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      aria-label={`${quote.quoteNumber} 비교 선택`}
                      type="checkbox"
                      checked={selected.includes(quote.id)}
                      onChange={() => toggle(quote.id)}
                    />
                  </td>
                  <td className="font-semibold text-signal">
                    {quote.quoteNumber}
                  </td>
                  <td>
                    {
                      data.customers.find(
                        (customer) => customer.id === quote.customerId,
                      )?.name
                    }
                  </td>
                  <td>{quote.productType}</td>
                  <td>
                    {quote.specification} · {quote.circuitCount}회선
                  </td>
                  <td>{quote.contractMonths}개월</td>
                  <td className="text-right">
                    {won(quote.monthlyPrice * quote.circuitCount)}
                  </td>
                  <td
                    className={`text-right font-semibold ${profit.profitMargin !== null && profit.profitMargin < 0 ? "text-red-600" : ""}`}
                  >
                    {profit.profitMargin ?? "-"}%
                  </td>
                  <td>
                    <Badge tone={tone(quote.status)}>{quote.status}</Badge>
                  </td>
                  <td>
                    {overdue ? (
                      <Badge tone="red">지연 · {quote.nextFollowUpDate}</Badge>
                    ) : (
                      quote.nextFollowUpDate || (
                        <span className="text-slate-400">추적일 없음</span>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {comparison.length >= 2 && (
        <section className="surface-card mt-5 overflow-x-auto p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="section-label">quote comparison</p>
              <h4 className="mt-1 font-bold">선택 견적 수익성 비교</h4>
            </div>
            <button
              className="text-sm text-slate-500"
              onClick={() => setSelected([])}
            >
              선택 해제
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            첫 번째 견적을 기준으로 차이를 표시합니다. 이익률만으로 최적안을
            단정하지 않습니다.
          </p>
          <table className="mt-4 w-full text-sm">
            <thead className="border-b text-left text-xs text-slate-500">
              <tr>
                <th className="pb-2">항목</th>
                {comparison.map((item) => (
                  <th key={item.quote.id} className="text-right">
                    {item.quote.quoteNumber}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparisonRows.map(([label, render]) => (
                <tr key={label} className="border-b">
                  <td className="py-2 font-medium">{label}</td>
                  {comparison.map((item) => (
                    <td className="text-right tabular-nums" key={item.quote.id}>
                      {render(item)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
