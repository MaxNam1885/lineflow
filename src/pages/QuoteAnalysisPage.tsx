import { useMemo, useState } from "react";
import demoData from "../data/lineflow_demo.json";
import {
  summarizeQuotes,
  type QuoteAnalysisRecord,
  type QuoteStatus,
} from "../lib/demoAnalytics";
import { Badge } from "../components/Badge";

type QuoteRow = QuoteAnalysisRecord & {
  requested_date: string;
  market: string;
  customer_segment: string;
  customer_id: string;
  owner_id: string;
  product: string;
  bandwidth: string;
  contract_term_raw: string;
  quoted_price_thousand_krw: number;
  unit_price_thousand_krw: number;
  contribution_margin_pct: number;
  ebitda_pct: number;
  committee_flag: string;
};
const quotes = demoData.tables.quotes as QuoteRow[];
const money = (value: number) => `${value.toLocaleString("ko-KR")}천원`;
const tone = (status: QuoteStatus) =>
  status === "수주" ? "green" : status === "실주" ? "red" : "blue";

export function QuoteAnalysisPage() {
  const [status, setStatus] = useState<QuoteStatus | "">("");
  const [product, setProduct] = useState("");
  const rows = useMemo(
    () =>
      quotes.filter(
        (row) =>
          (!status || row.status === status) &&
          (!product || row.product === product),
      ),
    [status, product],
  );
  const summary = useMemo(() => summarizeQuotes(rows), [rows]);
  const products = [...new Set(quotes.map((row) => row.product))];
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">synthetic demo only</p>
          <h3 className="mt-1 text-2xl font-bold">견적·수주·실주 분석</h3>
          <p className="mt-2 text-sm text-slate-500">
            견적가는 천원 단위입니다. 수주율은 수주 ÷ (수주 + 실주)이며 진행중은
            분모에서 제외합니다.
          </p>
        </div>
        <Badge tone="blue">가상 데이터 {quotes.length}건</Badge>
      </div>
      <div className="mt-6 grid grid-cols-4 gap-4">
        {[
          ["진행중", `${summary.statusCounts.진행중}건`, "blue"],
          ["수주", `${summary.statusCounts.수주}건`, "green"],
          ["실주", `${summary.statusCounts.실주}건`, "red"],
          [
            "수주율",
            summary.winRate === null ? "N/A" : `${summary.winRate.toFixed(2)}%`,
            "orange",
          ],
        ].map(([label, value, badgeTone]) => (
          <div
            key={label}
            className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
          >
            <Badge tone={badgeTone as "blue" | "green" | "red" | "orange"}>
              {label}
            </Badge>
            <p className="mt-3 font-serif text-3xl font-bold text-navy">
              {value}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-5 flex gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <select
          className="input w-40"
          value={status}
          onChange={(event) =>
            setStatus(event.target.value as QuoteStatus | "")
          }
        >
          <option value="">전체 상태</option>
          {(["진행중", "수주", "실주"] as const).map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          className="input w-44"
          value={product}
          onChange={(event) => setProduct(event.target.value)}
        >
          <option value="">전체 상품</option>
          {products.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <button
          className="text-sm text-slate-500"
          onClick={() => {
            setStatus("");
            setProduct("");
          }}
        >
          초기화
        </button>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_330px] gap-5">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">견적 ID</th>
                <th>요청일</th>
                <th>가상 고객 ID</th>
                <th>상품·대역폭</th>
                <th className="text-right">견적가</th>
                <th>상태</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="px-4 py-3 font-semibold text-blue-700">
                    {row.id}
                  </td>
                  <td>{row.requested_date}</td>
                  <td>{row.customer_id}</td>
                  <td>
                    {row.product} · {row.bandwidth}
                  </td>
                  <td className="text-right tabular-nums">
                    {money(row.quoted_price_thousand_krw)}
                  </td>
                  <td>
                    <Badge tone={tone(row.status)}>{row.status}</Badge>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    조건에 맞는 견적이 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <aside className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <h4 className="font-bold">실주 사유</h4>
          <p className="mt-1 text-xs text-slate-500">현재 필터 결과 기준</p>
          <div className="mt-4 space-y-3">
            {Object.entries(summary.lossReasons).map(([reason, count]) => (
              <div
                key={reason}
                className="flex items-center justify-between rounded bg-red-50 px-3 py-2 text-sm text-red-800"
              >
                <span>{reason}</span>
                <b>{count}건</b>
              </div>
            ))}
            {!Object.keys(summary.lossReasons).length && (
              <p className="text-sm text-slate-400">
                집계할 실주 사유가 없습니다.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
