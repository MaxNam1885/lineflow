import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { CountUp } from "../components/CountUp";
import { listTechRequests } from "../lib/techRequest";

export function TechRequestsPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const view = useMemo(
    () =>
      listTechRequests(
        data.techRequests ?? [],
        data.quotes,
        data.customers,
        today,
      ),
    [data, today],
  );
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="section-label">tech team requests</p>
          <h3 className="mt-1 text-2xl font-semibold">기술팀 요청 현황</h3>
          <p className="mt-1 text-sm text-slate-500">
            견적 요청을 저장하면 투자비 요청이 자동으로 만들어집니다. 회신이
            늦은 건부터 보여 줍니다.
          </p>
        </div>
        <button className="btn-primary" onClick={() => navigate("/quotes/new")}>
          + 신규 견적 요청 등록
        </button>
      </div>
      <section className="stagger mt-6 grid grid-cols-3 gap-3">
        {(
          [
            ["회신 지연", view.counts.overdue, "border-l-red-400"],
            ["회신 대기", view.counts.waiting, "border-l-signal"],
            ["회신 완료", view.counts.replied, "border-l-emerald-400"],
          ] as const
        ).map(([label, count, accent]) => (
          <div key={label} className={`surface-card border-l-4 p-4 ${accent}`}>
            <p className="kpi-label">{label}</p>
            <p className="kpi-value mt-2">
              <CountUp value={count} />
              <span className="ml-1 text-sm font-semibold text-slate-500">
                건
              </span>
            </p>
          </div>
        ))}
      </section>
      <section className="surface-card mt-4 overflow-x-auto">
        {view.rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            아직 기술팀에 보낸 요청이 없습니다. 신규 견적 요청을 등록하면 여기에
            나타납니다.
          </p>
        ) : (
          <table className="data-table min-w-[980px]">
            <thead>
              <tr>
                <th>상태</th>
                <th>견적·고객사</th>
                <th>요청 조건</th>
                <th>요청일</th>
                <th>회신 희망일</th>
                <th>회신 결과</th>
                <th className="text-right">투자비</th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map(
                ({ request, quote, customerName, state, daysOverdue }) => (
                  <tr
                    key={request.id}
                    data-interactive="true"
                    onClick={() => navigate(`/quotes/${quote.id}`)}
                  >
                    <td className="whitespace-nowrap">
                      <Badge
                        tone={
                          state === "회신 지연"
                            ? "red"
                            : state === "회신 대기"
                              ? "blue"
                              : "green"
                        }
                      >
                        {state}
                        {daysOverdue > 0 ? ` ${daysOverdue}일` : ""}
                      </Badge>
                    </td>
                    <td>
                      <p className="font-semibold">{customerName}</p>
                      <p className="text-xs text-slate-500">
                        {quote.quoteNumber} · {quote.status}
                      </p>
                    </td>
                    <td>
                      {quote.productType} {quote.specification} ·{" "}
                      {quote.circuitCount}회선
                      <br />
                      <span className="text-xs text-slate-500">
                        {quote.parentAddress} → {quote.childAddress}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">{request.requestedAt}</td>
                    <td className="whitespace-nowrap">{request.dueDate}</td>
                    <td>
                      {request.result ? (
                        <>
                          <Badge
                            tone={
                              request.result === "불가"
                                ? "red"
                                : request.result === "조건부가능"
                                  ? "orange"
                                  : "green"
                            }
                          >
                            {request.result}
                          </Badge>
                          {request.condition && (
                            <p className="mt-1 text-xs text-slate-500">
                              {request.condition}
                            </p>
                          )}
                        </>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {request.investmentCost === undefined
                        ? "-"
                        : won(request.investmentCost)}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
