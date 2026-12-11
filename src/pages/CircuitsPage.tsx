import { money } from "../lib/rfp";
import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { createRenewalQuote } from "../lib/workflows";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { summarizeContractRisk } from "../lib/contractManagement";

/** 만료 조회. 누르면 그 기간 안에 약정이 끝나는 회선만 보인다. */
const WITHIN = [30, 90, 180] as const;
const STATES = ["만료", "무약정", "개통 대기"] as const;

export function CircuitsPage() {
  const { data, today, dispatch } = useApp();
  const navigate = useNavigate();
  // 고른 조건은 주소에 둔다. 고객사 화면에서 넘어온 조건도 그대로 읽는다.
  const [params, setParams] = useSearchParams();
  const within = Number(params.get("within")) || 0;
  const state = params.get("state") ?? "";
  const customerId = params.get("customer") ?? "";
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    for (const other of ["within", "state"]) next.delete(other);
    if (value) next.set(key, value);
    setParams(next, { replace: true });
  };
  const customerOf = (id: string) => data.customers.find((c) => c.id === id);
  const rows = useMemo(
    () =>
      data.circuits
        .map((circuit) => ({
          circuit,
          status: getContractStatus(
            circuit.contractEndDate,
            today,
            circuit.status,
          ),
        }))
        .filter(({ circuit, status }) => {
          if (customerId && circuit.customerId !== customerId) return false;
          if (within)
            return (
              circuit.status === "사용중" &&
              status.daysRemaining !== null &&
              status.daysRemaining >= 0 &&
              status.daysRemaining <= within
            );
          if (state) return status.label === state;
          return true;
        })
        .sort(
          (a, b) =>
            (a.status.daysRemaining ?? 99999) -
            (b.status.daysRemaining ?? 99999),
        ),
    [data, today, within, state, customerId],
  );
  const risk = summarizeContractRisk(
    customerId
      ? data.circuits.filter((c) => c.customerId === customerId)
      : data.circuits,
    today,
  );
  const renewal = (id: string) => {
    const circuit = data.circuits.find((x) => x.id === id);
    if (!circuit) return;
    const year = today.slice(0, 4);
    const last = data.quotes
      .map((q) => q.quoteNumber.match(new RegExp(`^Q-${year}-(\\d+)$`)))
      .reduce((max, match) => Math.max(max, match ? Number(match[1]) : 0), 0);
    const quote = createRenewalQuote(
      circuit,
      `Q-${year}-${String(last + 1).padStart(3, "0")}`,
      today,
    );
    dispatch({ type: "upsertQuote", quote });
    navigate(`/quotes/${quote.id}`);
  };
  const filtering = Boolean(within || state || customerId);

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="page-title">회선·계약</h2>
          <p className="sub-text mt-0.5">
            운영 {risk.managed}회선 · 30일 이내 만료 {risk.within30} · 31~90일{" "}
            {risk.within90} · 만료 지남 {risk.expired} · 무약정{" "}
            {risk.uncontracted}
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={() => navigate("/circuits/new")}
        >
          + 회선 등록
        </button>
      </div>

      <div
        role="group"
        aria-label="회선 분류"
        className="mt-5 flex flex-wrap items-center gap-2"
      >
        <button
          className="chip"
          aria-pressed={!within && !state}
          onClick={() => set("", "")}
        >
          전체
        </button>
        {WITHIN.map((days) => (
          <button
            key={days}
            className="chip"
            aria-pressed={within === days}
            onClick={() => set("within", within === days ? "" : String(days))}
          >
            {days}일 이내 만료
          </button>
        ))}
        {STATES.map((label) => (
          <button
            key={label}
            className="chip"
            aria-pressed={state === label}
            onClick={() => set("state", state === label ? "" : label)}
          >
            {label}
          </button>
        ))}
        {customerId && (
          <span className="chip border-teal-600 bg-teal-50 text-teal-800">
            {customerOf(customerId)?.name ?? "고객사"}
            <button
              aria-label="고객사 조건 지우기"
              className="font-bold"
              onClick={() => {
                const next = new URLSearchParams(params);
                next.delete("customer");
                setParams(next, { replace: true });
              }}
            >
              ×
            </button>
          </span>
        )}
      </div>

      <div className="surface-card mt-4 overflow-hidden">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[760px]">
              <thead>
                <tr>
                  <th>회선번호</th>
                  <th>고객사</th>
                  <th>상품·규격</th>
                  <th>계약 만료일</th>
                  <th>재약정</th>
                  <th className="text-right">월 회선료</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ circuit: c, status }) => {
                  const customer = customerOf(c.customerId);
                  const urgent = ["만료", "30일 이내", "무약정"].includes(
                    status.label,
                  );
                  const renewable =
                    c.status === "사용중" &&
                    ["만료", "30일 이내", "90일 이내", "180일 이내"].includes(
                      status.label,
                    );
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link
                          className="font-bold text-ink hover:text-teal-700 hover:underline"
                          to={`/circuits/${c.id}`}
                        >
                          {c.circuitNumber || "회선번호 미정"}
                        </Link>
                      </td>
                      <td>
                        {customer ? (
                          <Link
                            className="hover:underline"
                            to={`/customers/${customer.id}`}
                          >
                            {customer.name}
                          </Link>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td>
                        {c.serviceLabel ?? c.productType} {c.specification}
                      </td>
                      <td>
                        <span className="block tabular-nums">
                          {c.contractEndDate || "-"}
                        </span>
                        <Badge
                          tone={
                            urgent
                              ? "red"
                              : ["90일 이내", "개통 대기"].includes(
                                    status.label,
                                  )
                                ? "orange"
                                : "gray"
                          }
                        >
                          {status.label}
                          {status.daysRemaining !== null &&
                          status.label !== "정상"
                            ? ` · ${status.daysRemaining}일`
                            : ""}
                        </Badge>
                      </td>
                      <td>{c.renewalStatus ?? "미착수"}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">
                        {money(c.monthlyPrice, c.currency)}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        {renewable && (
                          <button
                            onClick={() => renewal(c.id)}
                            className="link text-[13px]"
                          >
                            재약정 견적
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-14 text-center">
            <p className="section-title">
              {filtering
                ? "조건에 맞는 회선이 없습니다"
                : "아직 회선이 없습니다"}
            </p>
            {filtering && (
              <button
                className="btn-secondary mt-4"
                onClick={() => setParams({}, { replace: true })}
              >
                조건 지우기
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
