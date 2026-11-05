import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { calculateProfit } from "../lib/calculations";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ProfitSummary } from "../components/ProfitSummary";
import { createCircuitFromWonQuote } from "../lib/workflows";
export function QuoteDetailPage() {
  const { id } = useParams();
  const { data, dispatch, today } = useApp();
  const navigate = useNavigate();
  const quote = data.quotes.find((q) => q.id === id);
  const [confirm, setConfirm] = useState(false);
  if (!quote) return <p>견적을 찾을 수 없습니다.</p>;
  const customer = data.customers.find((c) => c.id === quote.customerId);
  const profit = calculateProfit({ ...quote, targetMargin: data.targetMargin });
  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="section-label">{quote.quoteNumber}</p>
          <h3 className="mt-1 text-2xl font-bold">
            {customer?.name} 견적 상세
          </h3>
        </div>
        <div className="flex gap-2">
          {quote.status === "수주" &&
            !data.circuits.some((c) => c.linkedQuoteId === quote.id) && (
              <button
                className="btn-primary"
                onClick={() => {
                  const circuit = createCircuitFromWonQuote(
                    quote,
                    `L-${today.slice(0, 4)}-${String(data.circuits.length + 1).padStart(3, "0")}`,
                    today,
                  );
                  dispatch({ type: "upsertCircuit", circuit });
                  navigate("/circuits");
                }}
              >
                회선 생성
              </button>
            )}
          <button
            className="btn-secondary"
            onClick={() => navigate(`/quotes/${id}/edit`)}
          >
            수정
          </button>
          <button className="btn-danger" onClick={() => setConfirm(true)}>
            삭제
          </button>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button
          className="btn-secondary"
          onClick={() => {
            const memo = window.prompt("접촉 내용을 기록하세요.");
            if (memo)
              dispatch({
                type: "upsertQuote",
                quote: {
                  ...quote,
                  lastContactDate: today,
                  contactHistory: [
                    ...(quote.contactHistory ?? []),
                    { id: crypto.randomUUID(), date: today, memo },
                  ],
                  updatedAt: today,
                },
              });
          }}
        >
          접촉 기록 추가
        </button>
        <select
          className="input w-32"
          value={quote.status}
          onChange={(e) =>
            dispatch({
              type: "upsertQuote",
              quote: {
                ...quote,
                status: e.target.value as typeof quote.status,
                updatedAt: today,
              },
            })
          }
        >
          {[
            "견적요청",
            "기술검토",
            "견적제출",
            "협상중",
            "수주",
            "실주",
            "보류",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-[1fr_360px] gap-6">
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <h4 className="font-bold">입력 정보</h4>
          <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-4 text-sm">
            {[
              ["상품 유형", quote.productType],
              ["회선 규격", quote.specification],
              ["상위국", quote.parentAddress],
              ["하위국", quote.childAddress],
              ["회선 수", `${quote.circuitCount}회선`],
              ["약정기간", `${quote.contractMonths}개월`],
              ["월 회선료", won(quote.monthlyPrice)],
              ["월 원가", won(quote.monthlyCost)],
              ["기술팀 투자비", won(quote.investmentCost)],
              [
                "견적 상태",
                <Badge
                  tone={
                    quote.status === "수주"
                      ? "green"
                      : quote.status === "실주" || quote.status === "보류"
                        ? "gray"
                        : "blue"
                  }
                >
                  {quote.status}
                </Badge>,
              ],
              ["다음 추적 예정일", quote.nextFollowUpDate || "추적일 없음"],
              ["메모", quote.memo || "-"],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <dt className="text-slate-400">{label}</dt>
                <dd className="mt-1 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 rounded-md bg-slate-50 p-4 text-sm">
            <p className="font-semibold">손익 핵심 결과</p>
            <p className="mt-2">
              예상 이익 {won(profit.expectedProfit)} · 이익률{" "}
              {profit.profitMargin ?? "-"}%
            </p>
          </div>
        </div>
        <ProfitSummary
          input={{ ...quote, targetMargin: data.targetMargin }}
          targetMargin={data.targetMargin}
        />
      </div>
      <ConfirmDialog
        open={confirm}
        title="견적을 삭제할까요?"
        message="삭제한 견적은 되돌릴 수 없습니다."
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          dispatch({ type: "deleteQuote", id: quote.id });
          navigate("/quotes");
        }}
      />
    </div>
  );
}
