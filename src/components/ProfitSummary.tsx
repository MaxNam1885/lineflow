import { simpleProfit, type Amounts } from "../lib/quoteCosts";
import { CONTRACT_MONTHS } from "../types";
import { won } from "./MoneyInput";

/**
 * 견적 등록 화면 옆의 간이 손익.
 * 약정기간 합계로 매출 − (월 원가 + 투자비)만 본다. 간접비·이자를 넣는 공헌이익과는 다른 지표라
 * 이름에 "간이"를 붙인다. 비용이 비어 있으면 이익률 대신 "원가 미정"을 보여 준다.
 */
export function ProfitSummary({
  amounts,
  circuitCount,
  contractMonths,
  targetMargin,
}: {
  amounts: Amounts;
  circuitCount: number;
  contractMonths: number;
  targetMargin: number;
}) {
  const input = { ...amounts, circuitCount, targetMargin };
  const result = simpleProfit({ ...input, contractMonths });
  const tone =
    result.margin === null
      ? "none"
      : result.margin < 0
        ? "negative"
        : result.belowTarget
          ? "warning"
          : "positive";
  const toneClass = {
    none: "text-slate-500",
    negative: "text-red-600",
    warning: "text-orange-600",
    positive: "text-emerald-600",
  }[tone];
  const money = (value: number | null, empty: string) =>
    value === null ? empty : won(value);
  const monthlyTotal =
    amounts.monthlyPrice !== null && circuitCount >= 1
      ? amounts.monthlyPrice * circuitCount
      : null;
  return (
    <aside className="surface-card sticky top-6 self-start p-5">
      <h3 className="text-lg font-bold">간이 손익</h3>
      <p className="mt-0.5 text-xs text-slate-500">
        약정 {contractMonths}개월 합계 · VAT 별도
      </p>
      <div className="mt-4 flex items-end justify-between">
        <p className="kpi-label">간이 예상 이익률</p>
        <p
          className={`font-bold tracking-tight tabular-nums ${result.margin === null ? "text-xl" : "text-3xl"} ${toneClass}`}
        >
          {result.marginText}
        </p>
      </div>
      {result.margin !== null && (
        <p className={`mt-1 text-right text-xs font-semibold ${toneClass}`}>
          {result.belowTarget
            ? `목표 이익률 ${targetMargin}% 미달`
            : `목표 이익률 ${targetMargin}% 이상`}
        </p>
      )}
      <dl className="mt-4 space-y-3 text-sm">
        <Row
          label={`전체 월 회선료 (${circuitCount}회선)`}
          value={money(monthlyTotal, "회선료 미정")}
        />
        <Row
          label="약정기간 매출"
          value={money(result.revenue, "회선료 미정")}
        />
        <Row
          label="약정기간 원가"
          value={money(result.totalCost, "원가 미정")}
        />
        <Row label="간이 예상 이익" value={money(result.profit, "원가 미정")} />
        <Row label="투자비 회수기간" value={result.paybackText} />
      </dl>
      {result.marginText === "원가 미정" && (
        <p className="mt-3 rounded bg-orange-50 p-2 text-xs font-semibold text-orange-700">
          회선당 월 원가와 일회성 투자비를 넣어야 이익률이 나옵니다. 비용이
          없으면 0을 넣어 주세요. 나중에 넣어도 됩니다.
        </p>
      )}
      <div className="mt-5 border-t pt-4">
        <p className="text-[11px] leading-5 text-slate-500">
          매출 = 회선당 월 회선료 × 회선 수 × 약정개월
          <br />
          원가 = 회선당 월 원가 × 회선 수 × 약정개월 + 일회성 투자비
          <br />
          간접비·이자를 넣은 공헌이익은 견적 상세에서 봅니다.
        </p>
      </div>
      <table className="mt-4 w-full text-xs">
        <thead>
          <tr className="text-left text-slate-400">
            <th>약정</th>
            <th className="text-right">간이 예상 이익</th>
            <th className="text-right">이익률</th>
          </tr>
        </thead>
        <tbody>
          {CONTRACT_MONTHS.map((months) => {
            const row = simpleProfit({ ...input, contractMonths: months });
            return (
              <tr
                key={months}
                className={`${row.profit !== null && row.profit < 0 ? "text-red-600" : ""} ${months === contractMonths ? "bg-burgundy-50/60 font-bold" : ""}`}
              >
                <td className="py-1.5">
                  {months}개월{months === contractMonths ? " · 선택" : ""}
                </td>
                <td className="text-right">{money(row.profit, "-")}</td>
                <td className="text-right">{row.marginText}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </aside>
  );
}
function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
