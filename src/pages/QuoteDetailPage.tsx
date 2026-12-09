import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { calculateProfit } from "../lib/calculations";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ProfitSummary } from "../components/ProfitSummary";
import { TechRequestPanel } from "../components/TechRequestPanel";
import { createCircuitsFromWonQuote } from "../lib/workflows";
import { changeQuoteStatus, getQuoteValidity } from "../lib/quoteManagement";
import { IN_PROGRESS_STATUSES } from "../types";
export function QuoteDetailPage() {
  const { id } = useParams();
  const { data, dispatch, today } = useApp();
  const navigate = useNavigate();
  const quote = data.quotes.find((q) => q.id === id);
  const [confirm, setConfirm] = useState(false);
  if (!quote) return <p>견적을 찾을 수 없습니다.</p>;
  const customer = data.customers.find((c) => c.id === quote.customerId);
  const profit = calculateProfit({ ...quote, targetMargin: data.targetMargin });
  const validity = getQuoteValidity(quote.quoteDate, today);
  const inProgress = IN_PROGRESS_STATUSES.includes(quote.status);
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
                  if (
                    !window.confirm(
                      `약정·개통 정보는 회선 화면에서 확인할 수 있습니다. 이 수주 견적을 기반으로 회선 ${quote.circuitCount}건을 등록할까요?`,
                    )
                  )
                    return;
                  createCircuitsFromWonQuote(
                    quote,
                    data.circuits.map((c) => c.circuitNumber),
                    today,
                  ).forEach((circuit) =>
                    dispatch({ type: "upsertCircuit", circuit }),
                  );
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
              quote: changeQuoteStatus(
                quote,
                e.target.value as typeof quote.status,
                window.prompt("상태 변경 사유 또는 메모를 입력하세요.") ??
                  "상태 변경",
                "로컬 사용자",
                today,
              ),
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
      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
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
              [
                "견적 유효기한 (견적일 + 4주)",
                validity ? (
                  <>
                    {validity.validUntil}{" "}
                    {inProgress &&
                      (validity.expired ? (
                        <Badge tone="red">
                          유효기간 지남 {-validity.daysLeft}일
                        </Badge>
                      ) : (
                        <Badge
                          tone={validity.daysLeft <= 7 ? "orange" : "gray"}
                        >
                          {validity.daysLeft}일 남음
                        </Badge>
                      ))}
                  </>
                ) : (
                  "견적일 없음"
                ),
              ],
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
            <p className="mt-1 text-slate-600">
              목표 {data.targetMargin}% 대비{" "}
              {profit.profitMargin === null
                ? "산정 불가"
                : `${Math.round((profit.profitMargin - data.targetMargin) * 10) / 10}%p`}{" "}
              · 목표 달성 최소 월 회선료 {won(profit.targetMonthlyPrice)}
            </p>
          </div>
          <div className="mt-6 border-t pt-5">
            <h4 className="font-bold">상태 변경 이력</h4>
            <div className="mt-3 space-y-3 text-sm">
              {(quote.statusHistory ?? []).length ? (
                (quote.statusHistory ?? []).map((item, index) => (
                  <div
                    className="border-l-2 border-cyan-500 pl-3"
                    key={`${item.changedAt}-${index}`}
                  >
                    <p className="font-medium">
                      {item.from} → {item.to}
                    </p>
                    <p className="text-slate-500">
                      {item.changedAt} · {item.actor} ·{" "}
                      {item.reason || "메모 없음"}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-slate-400">
                  아직 기록된 상태 변경 이력이 없습니다.
                </p>
              )}
            </div>
          </div>
          {data.circuits.filter((c) => c.linkedQuoteId === quote.id).length >
            0 && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-semibold">연결 회선</p>
              {data.circuits
                .filter((c) => c.linkedQuoteId === quote.id)
                .map((c) => (
                  <button
                    className="mr-2 text-sm font-semibold text-blue-600"
                    key={c.id}
                    onClick={() => navigate(`/circuits/${c.id}`)}
                  >
                    {c.circuitNumber}
                  </button>
                ))}
            </div>
          )}
        </div>
        <ProfitSummary
          input={{ ...quote, targetMargin: data.targetMargin }}
          targetMargin={data.targetMargin}
        />
      </div>
      <TechRequestPanel quote={quote} customerName={customer?.name ?? ""} />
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
