import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES } from "../types";
import { getContractStatus, isOverdueFollowUp } from "../lib/date";
import { Badge } from "../components/Badge";
import { listTechRequests } from "../lib/techRequest";

/** 한 묶음에 보여 주는 줄 수. 나머지는 "모두 보기"로 넘긴다. */
const MAX_ROWS = 5;

export function DashboardPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const customer = (id: string) =>
    data.customers.find((c) => c.id === id)?.name ?? "알 수 없음";

  // 1. 기술팀 회신을 기다리는 요청 (지연이 먼저 온다)
  const pending = listTechRequests(
    data.techRequests ?? [],
    data.quotes,
    data.customers,
    today,
  ).rows.filter((row) => row.state !== "회신 완료");

  // 2. 연락할 날이 지난 견적
  const overdue = data.quotes.filter(
    (q) =>
      IN_PROGRESS_STATUSES.includes(q.status) &&
      isOverdueFollowUp(q.status, q.nextFollowUpDate, today),
  );

  // 3. 약정이 90일 안에 끝나거나 무약정인 회선 (급한 것부터)
  const risky = data.circuits
    .filter((c) => c.status === "사용중")
    .map((circuit) => ({
      circuit,
      contract: getContractStatus(
        circuit.contractEndDate,
        today,
        circuit.status,
      ),
    }))
    .filter(({ contract }) =>
      ["30일 이내", "90일 이내", "무약정"].includes(contract.label),
    )
    .sort(
      (a, b) =>
        (a.contract.daysRemaining ?? -999) - (b.contract.daysRemaining ?? -999),
    );

  const total = pending.length + overdue.length + risky.length;

  const group = (
    title: string,
    count: number,
    allLabel: string,
    allTo: string,
    emptyText: string,
    rows: React.ReactNode,
  ) => (
    <section className="surface-card p-5">
      <div className="flex items-center justify-between">
        <h4 className="font-bold">
          {title}
          <span
            className={`ml-2 text-sm ${count ? "text-signal" : "text-slate-400"}`}
          >
            {count}건
          </span>
        </h4>
        <button
          className="text-xs font-semibold text-steel-600 hover:underline"
          onClick={() => navigate(allTo)}
        >
          {allLabel}
        </button>
      </div>
      {count ? (
        <ul className="mt-3 divide-y divide-slate-100">{rows}</ul>
      ) : (
        <p className="mt-3 text-sm text-slate-400">{emptyText}</p>
      )}
      {count > MAX_ROWS && (
        <p className="mt-2 text-xs text-slate-400">외 {count - MAX_ROWS}건</p>
      )}
    </section>
  );
  const rowClass =
    "flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm hover:bg-steel-50/70";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-2xl font-bold tracking-tight">
            {total ? `오늘 챙길 일 ${total}건` : "오늘 챙길 일이 없습니다"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            급한 것부터 위에 있습니다. 줄을 누르면 바로 처리 화면으로 갑니다.
          </p>
        </div>
        <button onClick={() => navigate("/quotes/new")} className="btn-primary">
          + 견적 요청 등록
        </button>
      </div>

      {group(
        "기술팀 회신 기다리는 요청",
        pending.length,
        "모두 보기",
        "/tech-requests",
        "기다리는 요청이 없습니다.",
        pending.slice(0, MAX_ROWS).map((row) => (
          <li key={row.request.id}>
            <button
              className={rowClass}
              onClick={() => navigate(`/quotes/${row.quote.id}`)}
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold">{row.customerName}</span>
                <span className="ml-2 text-slate-500">
                  {row.quote.productType} {row.quote.specification} ·{" "}
                  {row.quote.quoteNumber}
                </span>
              </span>
              {row.state === "회신 지연" ? (
                <Badge tone="red">{row.daysOverdue}일 지연</Badge>
              ) : (
                <Badge tone="gray">회신 대기</Badge>
              )}
            </button>
          </li>
        )),
      )}

      {group(
        "연락할 날이 지난 견적",
        overdue.length,
        "모두 보기",
        "/quotes?quick=overdue",
        "지연된 견적이 없습니다.",
        overdue.slice(0, MAX_ROWS).map((q) => (
          <li key={q.id}>
            <button
              className={rowClass}
              onClick={() => navigate(`/quotes/${q.id}`)}
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold">{customer(q.customerId)}</span>
                <span className="ml-2 text-slate-500">
                  {q.productType} {q.specification} · {q.quoteNumber}
                </span>
              </span>
              <Badge tone="red">{q.nextFollowUpDate} 예정</Badge>
            </button>
          </li>
        )),
      )}

      {group(
        "약정이 곧 끝나는 회선",
        risky.length,
        "모두 보기",
        "/circuits",
        "90일 안에 끝나는 약정이 없습니다.",
        risky.slice(0, MAX_ROWS).map(({ circuit, contract }) => (
          <li key={circuit.id}>
            <button
              className={rowClass}
              onClick={() => navigate(`/circuits/${circuit.id}`)}
            >
              <span className="min-w-0 truncate">
                <span className="font-semibold">
                  {customer(circuit.customerId)}
                </span>
                <span className="ml-2 text-slate-500">
                  {circuit.productType} {circuit.specification} ·{" "}
                  {circuit.circuitNumber}
                </span>
              </span>
              {contract.label === "무약정" ? (
                <Badge tone="red">무약정</Badge>
              ) : (
                <Badge tone={contract.label === "30일 이내" ? "red" : "orange"}>
                  {contract.daysRemaining}일 남음
                </Badge>
              )}
            </button>
          </li>
        )),
      )}
    </div>
  );
}
