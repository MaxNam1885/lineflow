import {
  calculateProfit,
  compareContractMonths,
  getProfitTone,
  type ProfitInput,
} from "../lib/calculations";
import { won } from "./MoneyInput";
export function ProfitSummary({
  input,
  targetMargin,
}: {
  input: ProfitInput;
  targetMargin: number;
}) {
  const result = calculateProfit(input);
  const tone = getProfitTone(result.profitMargin, targetMargin);
  return (
    <aside className="sticky top-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="section-label">실시간 손익 분석</p>
      <h3 className="mt-1 text-lg font-bold">계약 손익 요약</h3>
      <dl className="mt-4 space-y-3 text-sm">
        <Row label="총매출" value={won(result.totalRevenue)} />
        <Row label="총원가" value={won(result.totalCost)} />
        <Row label="예상 이익" value={won(result.expectedProfit)} />
        <Row
          label="예상 이익률"
          value={result.profitMargin === null ? "-" : `${result.profitMargin}%`}
          tone={tone}
        />
        <Row
          label="투자비 회수기간"
          value={
            result.paybackMonths ? `${result.paybackMonths}개월` : "회수 불가"
          }
        />
      </dl>
      {result.paybackWarning && (
        <p className="mt-3 rounded bg-orange-50 p-2 text-xs font-semibold text-orange-700">
          {result.paybackWarning}
        </p>
      )}
      <div className="mt-5 border-t pt-4">
        <p className="text-xs text-slate-500">교육용 단순 계산식 · VAT 별도</p>
        <p className="mt-1 text-[11px] leading-5 text-slate-500">
          총매출 = 월 회선료 × 회선 수 × 약정기간
          <br />
          총원가 = 월 원가 × 회선 수 × 약정기간 + 투자비
        </p>
      </div>
      <table className="mt-4 w-full text-xs">
        <thead>
          <tr className="text-left text-slate-400">
            <th>기간</th>
            <th className="text-right">예상 이익</th>
            <th className="text-right">이익률</th>
          </tr>
        </thead>
        <tbody>
          {compareContractMonths({ ...input, targetMargin }).map((row) => (
            <tr
              key={row.contractMonths}
              className={row.expectedProfit < 0 ? "text-red-600" : ""}
            >
              <td className="py-1.5">{row.contractMonths}개월</td>
              <td className="text-right">{won(row.expectedProfit)}</td>
              <td className="text-right">{row.profitMargin ?? "-"}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  );
}
function Row({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-500">{label}</dt>
      <dd
        className={`font-semibold tabular-nums ${tone === "negative" ? "text-red-600" : tone === "warning" ? "text-orange-600" : tone === "positive" ? "text-emerald-600" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
