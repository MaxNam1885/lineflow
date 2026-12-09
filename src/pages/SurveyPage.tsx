import { useMemo, useState } from "react";
import demoData from "../data/lineflow_demo.json";
import {
  summarizeSurveys,
  type FeasibilityStatus,
  type SurveyRecord,
} from "../lib/demoAnalytics";
import { Badge } from "../components/Badge";

type SurveyRow = SurveyRecord & {
  requested_at: string;
  inspection_type: string;
  customer_id: string;
  owner_id: string;
  service_type: string;
  bandwidth: string;
  interface_type: string;
  conditional_requirement: string | null;
};
const surveys = demoData.tables.surveys as SurveyRow[];
const labels: Record<FeasibilityStatus, string> = {
  feasible: "가능",
  conditional: "조건부가능",
  not_feasible: "불가",
  pending: "미처리",
  on_hold: "보류",
};
const tones: Record<
  FeasibilityStatus,
  "green" | "orange" | "red" | "blue" | "gray"
> = {
  feasible: "green",
  conditional: "orange",
  not_feasible: "red",
  pending: "blue",
  on_hold: "gray",
};
const unique = (values: string[]) => [...new Set(values)];

export function SurveyPage() {
  const [service, setService] = useState("");
  const [bandwidth, setBandwidth] = useState("");
  const [status, setStatus] = useState<FeasibilityStatus | "">("");
  const [customerId, setCustomerId] = useState("");
  const rows = useMemo(
    () =>
      surveys.filter(
        (row) =>
          (!service || row.service_type === service) &&
          (!bandwidth || row.bandwidth === bandwidth) &&
          (!status || row.feasibility_status === status) &&
          (!customerId || row.customer_id === customerId),
      ),
    [service, bandwidth, status, customerId],
  );
  const summary = useMemo(() => summarizeSurveys(rows), [rows]);
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">synthetic demo only</p>
          <h3 className="mt-1 text-2xl font-bold">기술실사 관리</h3>
          <p className="mt-2 text-sm text-slate-500">
            가상 고객 ID로 탐색만 제공합니다. 원본 데이터에는 검증된
            영업기회·실사 공통 키가 없어 자동 연결하지 않습니다.
          </p>
        </div>
        <Badge tone="blue">가상 데이터 {surveys.length}건</Badge>
      </div>
      <div className="mt-6 grid grid-cols-5 gap-4">
        {(
          [
            "feasible",
            "conditional",
            "not_feasible",
            "pending",
            "on_hold",
          ] as FeasibilityStatus[]
        ).map((item) => (
          <div
            key={item}
            className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm"
          >
            <Badge tone={tones[item]}>{labels[item]}</Badge>
            <p className="mt-3 font-serif text-3xl font-bold text-navy">
              {summary.statusCounts[item]}건
            </p>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <select
          className="input w-44"
          value={service}
          onChange={(event) => setService(event.target.value)}
        >
          <option value="">전체 서비스</option>
          {unique(surveys.map((row) => row.service_type)).map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          className="input w-36"
          value={bandwidth}
          onChange={(event) => setBandwidth(event.target.value)}
        >
          <option value="">전체 대역폭</option>
          {unique(surveys.map((row) => row.bandwidth)).map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select
          className="input w-40"
          value={status}
          onChange={(event) =>
            setStatus(event.target.value as FeasibilityStatus | "")
          }
        >
          <option value="">전체 가능여부</option>
          {(
            [
              "feasible",
              "conditional",
              "not_feasible",
              "pending",
              "on_hold",
            ] as FeasibilityStatus[]
          ).map((item) => (
            <option key={item} value={item}>
              {labels[item]}
            </option>
          ))}
        </select>
        <input
          className="input w-52"
          placeholder="가상 고객 ID 검색"
          value={customerId}
          onChange={(event) => setCustomerId(event.target.value)}
        />
        <button
          className="text-sm text-slate-500"
          onClick={() => {
            setService("");
            setBandwidth("");
            setStatus("");
            setCustomerId("");
          }}
        >
          초기화
        </button>
      </div>
      <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">실사 ID</th>
              <th>의뢰일</th>
              <th>가상 고객 ID</th>
              <th>서비스·대역폭</th>
              <th>인터페이스</th>
              <th>결과</th>
              <th>추가 요건</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t">
                <td className="px-4 py-3 font-semibold text-blue-700">
                  {row.id}
                </td>
                <td>{row.requested_at}</td>
                <td>{row.customer_id}</td>
                <td>
                  {row.service_type} · {row.bandwidth}
                </td>
                <td>{row.interface_type}</td>
                <td>
                  <Badge tone={tones[row.feasibility_status]}>
                    {labels[row.feasibility_status]}
                  </Badge>
                </td>
                <td>{row.conditional_requirement ?? "-"}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400">
                  조건에 맞는 실사가 없습니다.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
