import { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES, PRODUCT_TYPES, QUOTE_STATUSES } from "../types";
import { calculateProfit } from "../lib/calculations";
import { isOverdueFollowUp } from "../lib/date";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
const tone = (s: string) =>
  s === "수주"
    ? "green"
    : s === "실주" || s === "보류"
      ? "gray"
      : ("blue" as const);
export function QuotesPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const quick = new URLSearchParams(useLocation().search).get("quick") ?? "";
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [product, setProduct] = useState("");
  const rows = useMemo(
    () =>
      data.quotes
        .filter((q) => {
          const customer =
            data.customers.find((c) => c.id === q.customerId)?.name ?? "";
          return (
            (!search ||
              customer.includes(search) ||
              q.quoteNumber.includes(search)) &&
            (!status || q.status === status) &&
            (!product || q.productType === product) &&
            (quick !== "active" || IN_PROGRESS_STATUSES.includes(q.status)) &&
            (quick !== "overdue" ||
              isOverdueFollowUp(q.status, q.nextFollowUpDate, today))
          );
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [data, search, status, product, quick, today],
  );
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">quotation management</p>
          <h3 className="mt-1 text-2xl font-bold">견적 관리</h3>
        </div>
        <button className="btn-primary" onClick={() => navigate("/quotes/new")}>
          + 신규 견적 등록
        </button>
      </div>
      <div className="mt-6 flex gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <input
          className="input max-w-sm"
          placeholder="고객사 또는 견적번호 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="input w-36"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">전체 상태</option>
          {QUOTE_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          className="input w-40"
          value={product}
          onChange={(e) => setProduct(e.target.value)}
        >
          <option value="">전체 상품</option>
          {PRODUCT_TYPES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <button
          className={`btn-secondary ${quick === "active" ? "border-blue-500 text-blue-600" : ""}`}
          onClick={() => navigate("/quotes?quick=active")}
        >
          진행 중
        </button>
        <button
          className={`btn-secondary ${quick === "overdue" ? "border-red-500 text-red-600" : ""}`}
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
      <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">견적번호</th>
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
            {rows.map((q) => {
              const p = calculateProfit({
                ...q,
                targetMargin: data.targetMargin,
              });
              const overdue = isOverdueFollowUp(
                q.status,
                q.nextFollowUpDate,
                today,
              );
              return (
                <tr
                  key={q.id}
                  onClick={() => navigate(`/quotes/${q.id}`)}
                  className="cursor-pointer border-t hover:bg-blue-50"
                >
                  <td className="px-4 py-3 font-semibold text-blue-700">
                    {q.quoteNumber}
                  </td>
                  <td>
                    {data.customers.find((c) => c.id === q.customerId)?.name}
                  </td>
                  <td>{q.productType}</td>
                  <td>
                    {q.specification} · {q.circuitCount}회선
                  </td>
                  <td>{q.contractMonths}개월</td>
                  <td className="text-right tabular-nums">
                    {won(q.monthlyPrice * q.circuitCount)}
                  </td>
                  <td
                    className={`text-right font-semibold ${p.profitMargin !== null && p.profitMargin < 0 ? "text-red-600" : ""}`}
                  >
                    {p.profitMargin ?? "-"}%
                  </td>
                  <td>
                    <Badge tone={tone(q.status)}>{q.status}</Badge>
                  </td>
                  <td>
                    {overdue ? (
                      <Badge tone="red">지연 · {q.nextFollowUpDate}</Badge>
                    ) : (
                      q.nextFollowUpDate || (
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
    </div>
  );
}
