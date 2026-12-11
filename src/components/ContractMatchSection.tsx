import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { won } from "./MoneyInput";
import { Badge } from "./Badge";
import { matchSettlement, type MatchState } from "../lib/settlementMatch";
import type { RevenueLine } from "../lib/revenueLedger";

const PAGE_SIZE = 50;
const STATES: MatchState[] = ["매칭됨", "미매칭", "확인 필요"];

const diff = (value: number | null) =>
  value === null ? (
    <span className="text-sage-400">-</span>
  ) : (
    <span
      className={
        value === 0 ? "text-sage-500" : value < 0 ? "text-red-700" : ""
      }
    >
      {value > 0 ? "+" : ""}
      {won(value)}
    </span>
  );

/**
 * 정산 행의 회선번호로 계약을 찾아, 고른 정산월의 실제 매출·임차비를 계약 기준과 나란히 보여 준다.
 * 파일은 브라우저 안에서만 다룬다.
 */
export function ContractMatchSection({ lines }: { lines: RevenueLine[] }) {
  const { data } = useApp();
  const [month, setMonth] = useState("");
  const [state, setState] = useState<MatchState | "">("");
  const [shown, setShown] = useState(PAGE_SIZE);
  const result = useMemo(
    () =>
      matchSettlement(
        lines,
        data.circuits,
        data.quotes,
        data.quoteDocuments ?? [],
        month,
      ),
    [lines, data, month],
  );
  // 손볼 것이 먼저 보이게: 확인 필요 → 매칭됨 → 미매칭. 같은 상태 안에서는 파일 순서 그대로.
  const order: Record<MatchState, number> = {
    "확인 필요": 0,
    매칭됨: 1,
    미매칭: 2,
  };
  const rows = result.rows
    .filter((row) => !state || row.state === state)
    .sort((a, b) => order[a.state] - order[b.state] || a.index - b.index);
  const customerOf = (id: string) => data.customers.find((c) => c.id === id);

  return (
    <section className="surface-card mt-5 overflow-hidden">
      <div className="p-5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="section-title">계약과 비교</h3>
          <label className="flex items-center gap-2 text-[13px] text-sage-600">
            정산월
            <select
              aria-label="정산월"
              className="input h-9 w-32"
              value={result.month}
              onChange={(event) => {
                setMonth(event.target.value);
                setShown(PAGE_SIZE);
              }}
            >
              {result.months.map((item) => (
                <option key={item}>{item}</option>
              ))}
              {!result.months.length && <option value="">미기재</option>}
            </select>
          </label>
        </div>
        <p className="sub-text mt-1">
          정산 행의 회선번호로 회선·계약을 찾아, 그 회선 1개의 기준 월 요금·월
          비용과 견줍니다. 매출 차이 = 실제 매출 − 기준 월 요금, 비용 차이 =
          실제 임차비 − 기준 월 비용. 기준은 VAT 별도이고, 일회성
          설치비·투자비는 넣지 않습니다.
        </p>
        <div
          role="group"
          aria-label="계약 연결 상태"
          className="mt-3 flex flex-wrap gap-2"
        >
          <button
            className="chip"
            aria-pressed={!state}
            onClick={() => setState("")}
          >
            전체
            <span className="tabular-nums opacity-70">
              {result.rows.length.toLocaleString()}
            </span>
          </button>
          {STATES.map((item) => (
            <button
              key={item}
              className="chip"
              aria-pressed={state === item}
              onClick={() => {
                setState(state === item ? "" : item);
                setShown(PAGE_SIZE);
              }}
            >
              {item}
              <span className="tabular-nums opacity-70">
                {result.counts[item].toLocaleString()}
              </span>
            </button>
          ))}
        </div>
      </div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[980px] [&_td]:px-3 [&_th]:px-3">
            <thead>
              <tr>
                <th>회선번호 · 고객사</th>
                <th>연결</th>
                <th className="text-right">실제 매출</th>
                <th className="text-right">기준 월 요금</th>
                <th className="text-right">매출 차이</th>
                <th className="text-right">실제 임차비</th>
                <th className="text-right">기준 월 비용</th>
                <th className="text-right">비용 차이</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((row) => {
                const customer = row.circuit
                  ? customerOf(row.circuit.customerId)
                  : undefined;
                const grouped = row.sameNumberRows > 1;
                return (
                  <tr key={row.index} className="align-top">
                    <td className="max-w-[220px]">
                      <span className="block font-semibold">
                        {row.line.circuitNumber || "(번호 없음)"}
                      </span>
                      <span className="block break-words text-[13px] text-sage-500">
                        {row.line.customer}
                      </span>
                    </td>
                    <td className="max-w-[280px]">
                      <Badge
                        tone={
                          row.state === "매칭됨"
                            ? "green"
                            : row.state === "미매칭"
                              ? "gray"
                              : "orange"
                        }
                      >
                        {row.state}
                      </Badge>
                      {row.circuit && (
                        <Link
                          className="link ml-2 text-[13px]"
                          to={`/circuits/${row.circuit.id}`}
                        >
                          계약 보기
                          {customer ? ` (${customer.name})` : ""}
                        </Link>
                      )}
                      {!row.circuit &&
                        row.candidates.map((candidate, index) => (
                          <Link
                            key={candidate.id}
                            className="link ml-2 text-[13px]"
                            to={`/circuits/${candidate.id}`}
                          >
                            후보 {index + 1}
                          </Link>
                        ))}
                      {row.reason && (
                        <span className="mt-1 block text-[13px] text-sage-600">
                          {row.reason}
                        </span>
                      )}
                      {row.baseline?.source && (
                        <span className="mt-0.5 block text-xs text-sage-500">
                          기준: {row.baseline.source}
                        </span>
                      )}
                      {row.vatSuspected && (
                        <span className="mt-0.5 block text-xs font-semibold text-orange-700">
                          실제 매출이 기준의 1.1배입니다. 파일 금액이 VAT
                          포함인지 확인해 주세요.
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {won(row.line.amount)}
                      {grouped && (
                        <span className="block text-xs text-sage-500">
                          {row.sameNumberRows}행 합계 {won(row.groupAmount)}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {row.baseline?.monthlyPrice != null ? (
                        won(row.baseline.monthlyPrice)
                      ) : (
                        <span className="text-sage-400">
                          {row.circuit ? "없음" : "-"}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right font-semibold">
                      {diff(row.revenueDiff)}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {won(row.line.leaseCost)}
                      {grouped && (
                        <span className="block text-xs text-sage-500">
                          합계 {won(row.groupLeaseCost)}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {row.baseline?.monthlyCost != null ? (
                        won(row.baseline.monthlyCost)
                      ) : (
                        <span className="text-sage-400">
                          {row.circuit ? "없음" : "-"}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right font-semibold">
                      {/* 비용은 늘어난 쪽이 나쁜 쪽이다 */}
                      {row.costDiff === null ? (
                        <span className="text-sage-400">-</span>
                      ) : (
                        <span
                          className={
                            row.costDiff > 0 ? "text-red-700" : "text-sage-500"
                          }
                        >
                          {row.costDiff > 0 ? "+" : ""}
                          {won(row.costDiff)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="px-5 pb-6 text-sage-500">
          {state ? `${state} 상태인 행이 없습니다.` : "비교할 행이 없습니다."}
        </p>
      )}
      {rows.length > shown && (
        <div className="border-t border-line p-3 text-center">
          <button
            className="btn-secondary"
            onClick={() => setShown(shown + PAGE_SIZE)}
          >
            더 보기 ({(rows.length - shown).toLocaleString()}행 남음)
          </button>
        </div>
      )}
    </section>
  );
}
