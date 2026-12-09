import { useMemo, useState } from "react";
import demoData from "../data/lineflow_demo.json";
import {
  filterPipeline,
  summarizePipeline,
  type PipelineFilters,
  type PipelineRecord,
} from "../lib/demoAnalytics";
import { Badge } from "../components/Badge";

type PipelineRow = PipelineRecord & {
  added_week: string;
  origin: string;
  market: string;
  customer_id: string;
  owner_id: string;
};
const pipeline = demoData.tables.pipeline as PipelineRow[];
const unique = (values: string[]) => [...new Set(values)];
const money = (value: number) =>
  `${value.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}백만원`;
const filterOptions: Array<{
  key: keyof PipelineFilters;
  label: string;
  options: string[];
}> = [
  {
    key: "month",
    label: "전체 월",
    options: unique(pipeline.map((row) => row.month)),
  },
  {
    key: "product",
    label: "전체 상품",
    options: unique(pipeline.map((row) => row.product)),
  },
  {
    key: "customerSegment",
    label: "전체 고객군",
    options: unique(pipeline.map((row) => row.customer_segment)),
  },
  { key: "probability", label: "전체 확률", options: ["30", "50", "80"] },
];

export function PipelinePage() {
  const [filters, setFilters] = useState<PipelineFilters>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = useMemo(() => filterPipeline(pipeline, filters), [filters]);
  const summary = useMemo(() => summarizePipeline(rows), [rows]);
  const selected = rows.find((row) => row.id === selectedId);
  const change = (key: keyof PipelineFilters, value: string) =>
    setFilters((current) => ({ ...current, [key]: value }));
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">synthetic demo only</p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight">
            영업 파이프라인
          </h3>
          <p className="mt-2 text-sm text-slate-500">
            원본 매출금액(백만원) · 가중 금액은 수주확률 기반 시뮬레이션이며
            확정 수주액이 아닙니다.
          </p>
        </div>
        <Badge tone="blue">가상 2026년 10~12월</Badge>
      </div>
      <div className="mt-6 grid grid-cols-4 gap-3">
        {[
          ["영업기회", `${summary.count}건`],
          ["원본 매출금액", money(summary.amountMillionKrw)],
          ["확률 가중 금액", money(summary.weightedAmountMillionKrw)],
          [
            "수주확률별",
            `30% ${summary.probabilityCounts[30]} · 50% ${summary.probabilityCounts[50]} · 80% ${summary.probabilityCounts[80]}`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="surface-card min-h-32 p-5">
            <p className="text-xs font-semibold tracking-wide text-slate-500">
              {label}
            </p>
            <p className="mt-3 text-xl font-semibold text-navy tabular-nums">
              {value}
            </p>
          </div>
        ))}
      </div>
      <div className="surface-card mt-5 flex flex-wrap items-center gap-3 p-4">
        {filterOptions.map(({ key, label, options }) => (
          <select
            key={key}
            className="input w-44"
            value={filters[key] ?? ""}
            onChange={(event) => change(key, event.target.value)}
          >
            <option value="">{label}</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {key === "probability" ? `${option}%` : option}
              </option>
            ))}
          </select>
        ))}
        <button
          className="text-sm text-slate-500"
          onClick={() => {
            setFilters({});
            setSelectedId(null);
          }}
        >
          초기화
        </button>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_330px] gap-4">
        <div className="surface-card overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th className="px-4 py-3">기회 ID</th>
                <th>월·추가 주차</th>
                <th>상품</th>
                <th>고객군</th>
                <th className="text-right">원본 매출금액</th>
                <th>확률</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => setSelectedId(row.id)}
                  data-interactive="true"
                >
                  <td className="font-semibold text-signal">{row.id}</td>
                  <td>
                    {row.month} · {row.added_week}
                  </td>
                  <td>{row.product}</td>
                  <td>{row.customer_segment}</td>
                  <td className="text-right">
                    {money(row.amount_million_krw)}
                  </td>
                  <td>
                    <Badge tone="blue">{row.probability_pct}%</Badge>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    조건에 맞는 영업기회가 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <aside className="surface-card p-5">
          <h4 className="font-semibold">기회 상세</h4>
          {selected ? (
            <dl className="mt-4 space-y-4 text-sm">
              {[
                ["기회 ID", selected.id],
                ["고객 ID", selected.customer_id],
                ["담당 ID", selected.owner_id],
                ["구분", `${selected.origin} · ${selected.market}`],
                ["상품", selected.product],
                ["가중 금액", money(selected.weighted_amount_million_krw)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="mt-1 font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-4 text-sm text-slate-400">
              목록 항목을 선택하면 가상 데이터 상세를 표시합니다.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
