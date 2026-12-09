import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { createRenewalQuote } from "../lib/workflows";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { summarizeContractRisk } from "../lib/contractManagement";
export function CircuitsPage() {
  const { data, today, dispatch } = useApp();
  const navigate = useNavigate();
  const [filter, setFilter] = useState("");
  const rows = useMemo(
    () =>
      data.circuits.filter((c) => {
        const s = getContractStatus(c.contractEndDate, today, c.status);
        return !filter || s.label === filter;
      }),
    [data, today, filter],
  );
  const customer = (id: string) =>
    data.customers.find((c) => c.id === id)?.name ?? "-";
  const risk = summarizeContractRisk(data.circuits, today);
  const renewal = (id: string) => {
    const c = data.circuits.find((x) => x.id === id);
    if (!c) return;
    const n = `Q-${today.slice(0, 4)}-${String(data.quotes.length + 1).padStart(3, "0")}`;
    const q = createRenewalQuote(c, n, today);
    dispatch({ type: "upsertQuote", quote: q });
    navigate(`/quotes/${q.id}`);
  };
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">circuit renewal</p>
          <h3 className="mt-1 text-2xl font-bold">회선 및 재약정 관리</h3>
        </div>
        <button
          className="btn-primary"
          onClick={() => navigate("/circuits/new")}
        >
          + 회선 등록
        </button>
      </div>
      <div className="mt-6 flex gap-2">
        {["", "30일 이내", "90일 이내", "180일 이내", "무약정", "정상"].map(
          (v) => (
            <button
              key={v || "all"}
              onClick={() => setFilter(v)}
              className={`btn-secondary ${filter === v ? "border-blue-500 text-blue-600" : ""}`}
            >
              {v || "전체"}
            </button>
          ),
        )}
      </div>
      <section className="stagger mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ["관리 회선", `${risk.managed}회선`],
          ["30일 이내", `${risk.within30}회선`],
          ["31~90일", `${risk.within90}회선`],
          ["만료 미처리", `${risk.expired}회선`],
          ["재약정 진행", `${risk.renewalInProgress}회선`],
          ["위험 MRC", won(risk.riskMrc)],
        ].map(([label, value]) => (
          <div className="surface-card p-4" key={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-2 text-lg font-bold">{value}</p>
          </div>
        ))}
      </section>
      <div className="mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">회선번호</th>
              <th>고객사</th>
              <th>상품·규격</th>
              <th>약정 종료일</th>
              <th>상태</th>
              <th className="text-right">월 회선료</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const s = getContractStatus(c.contractEndDate, today, c.status);
              const tone =
                s.label === "무약정"
                  ? "red"
                  : s.label === "정상"
                    ? "green"
                    : s.label === "해지"
                      ? "gray"
                      : "orange";
              const renewable =
                c.status === "사용중" &&
                (s.label === "30일 이내" || s.label === "90일 이내");
              return (
                <tr key={c.id} className="border-t">
                  <td className="px-4 py-3 font-semibold text-blue-700">
                    <button onClick={() => navigate(`/circuits/${c.id}`)}>
                      {c.circuitNumber}
                    </button>
                  </td>
                  <td>{customer(c.customerId)}</td>
                  <td>
                    {c.productType} · {c.specification}
                  </td>
                  <td>{c.contractEndDate || "-"}</td>
                  <td>
                    <Badge tone={tone}>
                      {s.label}
                      {s.daysRemaining !== null
                        ? ` · ${s.daysRemaining}일`
                        : ""}
                    </Badge>
                  </td>
                  <td className="text-right tabular-nums">
                    {won(c.monthlyPrice)}
                  </td>
                  <td>
                    {renewable ? (
                      <button
                        onClick={() => renewal(c.id)}
                        className="text-sm font-semibold text-blue-600"
                      >
                        재약정 견적
                      </button>
                    ) : null}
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
