import { useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import { buildSettlementPlan } from "../lib/settlement";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";

export function SettlementPage() {
  const { data, dispatch, today } = useApp();
  const [targetMonth, setTargetMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState<"all" | "review">("all");
  const plan = useMemo(
    () => buildSettlementPlan({ ...data, targetMonth }),
    [data, targetMonth],
  );
  const reviews = data.settlementReviews ?? [];
  const rows =
    filter === "review"
      ? plan.rows.filter((row) => row.reasons.length)
      : plan.rows;
  const reviewFor = (circuitId: string) =>
    reviews.find(
      (review) =>
        review.circuitId === circuitId && review.targetMonth === targetMonth,
    );
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">planned monthly settlement</p>
          <h3 className="mt-1 text-2xl font-semibold">월별 정산 예정 관리</h3>
          <p className="mt-1 text-sm text-slate-500">
            예상값이며 세금계산서·입금·ERP 연동은 이번 MVP 범위가 아닙니다.
          </p>
        </div>
        <label>
          <span className="label">대상 연월</span>
          <input
            className="input"
            type="month"
            value={targetMonth}
            onChange={(event) => setTargetMonth(event.target.value)}
          />
        </label>
      </div>
      <section className="stagger mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ["예상 매출", won(plan.summary.expectedRevenue)],
          ["예상 원가", won(plan.summary.expectedCost)],
          ["예상 마진", won(plan.summary.expectedMargin)],
          [
            "평균 마진율",
            plan.summary.averageMarginRate === null
              ? "-"
              : `${plan.summary.averageMarginRate}%`,
          ],
          ["정산 대상", `${plan.summary.eligibleCount}회선`],
          ["확인 필요", `${plan.summary.needsReviewCount}회선`],
        ].map(([label, value]) => (
          <div key={label} className="surface-card p-4">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-2 text-lg font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </section>
      <div className="mt-5 flex gap-2">
        <button
          className={`btn-secondary ${filter === "all" ? "border-signal text-signal" : ""}`}
          onClick={() => setFilter("all")}
        >
          전체
        </button>
        <button
          className={`btn-secondary ${filter === "review" ? "border-orange-500 text-orange-700" : ""}`}
          onClick={() => setFilter("review")}
        >
          확인 필요
        </button>
      </div>
      <section className="surface-card mt-4 overflow-x-auto">
        <table className="data-table min-w-[1100px]">
          <thead>
            <tr>
              <th className="px-4 py-3">고객사·회선</th>
              <th>상품</th>
              <th className="text-right">예상 매출</th>
              <th className="text-right">예상 원가</th>
              <th className="text-right">예상 마진</th>
              <th>확인 필요 사유</th>
              <th>검토 상태·메모</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const review = reviewFor(row.circuitId);
              return (
                <tr key={row.circuitId}>
                  <td className="px-4 py-3">
                    <p className="font-semibold">{row.customerName}</p>
                    <p className="text-xs text-slate-500">
                      {row.circuitNumber}
                    </p>
                  </td>
                  <td>{row.productType}</td>
                  <td className="text-right">
                    {row.expectedRevenue === null
                      ? "-"
                      : won(row.expectedRevenue)}
                  </td>
                  <td className="text-right">
                    {row.expectedCost === null ? "-" : won(row.expectedCost)}
                  </td>
                  <td
                    className={`text-right font-semibold ${row.expectedMargin !== null && row.expectedMargin < 0 ? "text-red-600" : ""}`}
                  >
                    {row.expectedMargin === null
                      ? "-"
                      : won(row.expectedMargin)}
                    <br />
                    <span className="text-xs font-normal">
                      {row.expectedMarginRate === null
                        ? ""
                        : `${row.expectedMarginRate}%`}
                    </span>
                  </td>
                  <td>
                    {row.reasons.length ? (
                      <div className="space-y-1">
                        {row.reasons.map((reason) => (
                          <Badge key={reason} tone="orange">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <Badge tone="green">정상 예정</Badge>
                    )}
                  </td>
                  <td>
                    <select
                      className="input w-28 text-xs"
                      value={
                        review?.status ??
                        (row.reasons.length ? "확인 필요" : "미확인")
                      }
                      onChange={(event) =>
                        dispatch({
                          type: "upsertSettlementReview",
                          review: {
                            circuitId: row.circuitId,
                            targetMonth,
                            status: event.target.value as
                              "미확인" | "확인" | "확인 필요",
                            memo: review?.memo ?? "",
                            updatedAt: today,
                          },
                        })
                      }
                    >
                      <option>미확인</option>
                      <option>확인</option>
                      <option>확인 필요</option>
                    </select>
                    <input
                      className="input mt-1 w-40 text-xs"
                      placeholder="검토 메모"
                      defaultValue={review?.memo ?? ""}
                      onBlur={(event) =>
                        dispatch({
                          type: "upsertSettlementReview",
                          review: {
                            circuitId: row.circuitId,
                            targetMonth,
                            status:
                              review?.status ??
                              (row.reasons.length ? "확인 필요" : "미확인"),
                            memo: event.target.value,
                            updatedAt: today,
                          },
                        })
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
