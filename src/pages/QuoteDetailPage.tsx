import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { won } from "../components/MoneyInput";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { QuoteProfitPanel } from "../components/QuoteProfitPanel";
import { TechReplyStep, TechSendStep } from "../components/QuoteSteps";
import { createCircuitsFromWonQuote } from "../lib/workflows";
import { changeQuoteStatus, getQuoteValidity } from "../lib/quoteManagement";
import { quoteStage } from "../lib/quoteStage";
import { amountsOf } from "../lib/quoteCosts";
import type { QuoteStatus } from "../types";

/**
 * 견적 한 건을 실제 업무 순서대로 보여 준다.
 * 지금 할 단계만 펼치고, 단계마다 버튼 하나로 다음 단계로 넘어간다.
 */
export function QuoteDetailPage() {
  const { id } = useParams();
  const { data, dispatch, today } = useApp();
  const navigate = useNavigate();
  const quote = data.quotes.find((q) => q.id === id);
  const [confirm, setConfirm] = useState(false);
  const [picked, setPicked] = useState<{ step: number; at: number } | null>(
    null,
  );
  if (!quote) return <p>견적을 찾을 수 없습니다.</p>;
  const customer = data.customers.find((c) => c.id === quote.customerId);
  const request = (data.techRequests ?? []).find(
    (item) => item.quoteId === quote.id,
  );
  const circuits = data.circuits.filter((c) => c.linkedQuoteId === quote.id);
  const validity = getQuoteValidity(quote.quoteDate, today);
  const amounts = amountsOf(quote, request);

  const replied = request?.status === "회신";
  const infeasible = replied && request?.result === "불가";
  const submitted = ["견적제출", "협상중", "수주"].includes(quote.status);
  const closed = quote.status === "실주" || quote.status === "보류";
  const won_ = quote.status === "수주";

  const setStatus = (status: QuoteStatus, reason: string, base = quote) => {
    const next = changeQuoteStatus(base, status, reason, "LineFlow", today);
    dispatch({ type: "upsertQuote", quote: { ...next, updatedAt: today } });
    return next;
  };
  // 이미 만든 회선이 있으면 다시 만들지 않는다.
  const makeCircuits = (wonQuote: typeof quote) => {
    if (circuits.length) return;
    createCircuitsFromWonQuote(
      wonQuote,
      data.circuits.map((c) => c.circuitNumber),
      today,
    ).forEach((circuit) => dispatch({ type: "upsertCircuit", circuit }));
  };
  // 수주하면 회선·계약을 바로 만든다.
  const win = () => makeCircuits(setStatus("수주", "고객 수주 확정"));

  const steps = [
    {
      label: "고객 요청",
      done: true,
      summary: `${quote.productType} ${quote.specification} · ${quote.circuitCount}회선 · ${quote.contractMonths}개월`,
    },
    {
      label: "기술팀에 투자비 요청 보내기",
      done: request?.delivery === "메일 창" || replied || submitted,
      summary: request
        ? request.delivery === "메일 창" || replied
          ? `${request.requestedAt} 요청 · 보냄`
          : "아직 보내지 않음"
        : "요청 없음",
    },
    {
      label: "투자비 회신 받기",
      done: replied || submitted,
      summary: replied
        ? `${request?.result}${request?.investmentCost === undefined ? "" : ` · 투자비 ${won(request.investmentCost)}`}`
        : request
          ? request.dueDate < today
            ? "회신 지연"
            : `회신 희망일 ${request.dueDate}`
          : "",
    },
    {
      label: "수익률 보고 금액 정하기",
      done: submitted,
      summary:
        amounts.monthlyPrice !== null
          ? `회선당 월 ${won(amounts.monthlyPrice)}`
          : "금액 미정",
    },
    {
      label: "고객 답변",
      done: won_,
      summary: submitted || closed ? quote.status : "",
    },
  ];
  // 목록 화면과 같은 판단을 쓴다.
  const current = quoteStage(quote, request, today).current;
  // 직접 펼친 단계는 다음 단계로 넘어가면 잊는다.
  // 수주까지 끝난 견적은 마지막 단계(만든 회선)를 펼쳐 둔다.
  const shown =
    picked && picked.at === current
      ? picked.step
      : won_
        ? steps.length - 1
        : current;

  const body = (index: number) => {
    if (index === 0)
      return (
        <>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
            {[
              ["상품", `${quote.productType} ${quote.specification}`],
              ["회선 수", `${quote.circuitCount}회선`],
              ["약정기간", `${quote.contractMonths}개월`],
              ["상위국", quote.parentAddress || "-"],
              ["하위국", quote.childAddress || "-"],
              [
                "견적 유효기한",
                validity
                  ? `${validity.validUntil}${validity.expired ? " (지남)" : ""}`
                  : "-",
              ],
              [
                "회선당 월 원가",
                amounts.monthlyCost === null
                  ? "미입력"
                  : won(amounts.monthlyCost),
              ],
              ["메모", quote.memo || "-"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-slate-400">{label}</dt>
                <dd className="mt-1 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <button
            className="btn-secondary mt-4"
            onClick={() => navigate(`/quotes/${quote.id}/edit`)}
          >
            내용 수정
          </button>
        </>
      );
    if (index === 1)
      return (
        <TechSendStep
          quote={quote}
          customerName={customer?.name ?? ""}
          request={request}
        />
      );
    if (index === 2)
      return request ? (
        <TechReplyStep quote={quote} request={request} />
      ) : (
        <p className="text-sm text-slate-500">
          먼저 위 단계에서 기술팀 요청을 만들어 주세요.
        </p>
      );
    if (index === 3)
      return infeasible ? (
        <>
          <p className="text-sm text-red-700">
            기술팀이 구성 불가로 회신했습니다. 이 견적을 정리해 주세요.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              className="btn-secondary"
              onClick={() => setStatus("보류", "구성 불가 회신")}
            >
              보류로 정리
            </button>
            <button
              className="btn-secondary"
              onClick={() => setStatus("실주", "구성 불가 회신")}
            >
              실주로 정리
            </button>
          </div>
        </>
      ) : (
        <QuoteProfitPanel
          quote={quote}
          request={request}
          actionLabel={
            submitted || closed ? "바꾼 금액 저장" : "이 금액으로 견적 제출"
          }
          alwaysShowAction={!submitted && !closed}
          onAction={(priced) =>
            submitted || closed
              ? dispatch({
                  type: "upsertQuote",
                  quote: { ...priced, updatedAt: today },
                })
              : setStatus("견적제출", "금액 확정 후 견적 제출", priced)
          }
        />
      );
    return won_ ? (
      <div className="text-sm">
        {circuits.length ? (
          <p className="font-semibold text-emerald-700">
            수주했습니다. 회선·계약 {circuits.length}건이 등록되어 있습니다.
          </p>
        ) : (
          <>
            <p className="text-slate-600">
              수주한 견적인데 아직 회선·계약이 없습니다.
            </p>
            <button
              className="btn-primary mt-3"
              onClick={() => makeCircuits(quote)}
            >
              회선·계약 {quote.circuitCount}건 만들기
            </button>
          </>
        )}
        <div className="mt-2 flex flex-wrap gap-3">
          {circuits.map((c) => (
            <button
              key={c.id}
              className="font-semibold text-steel-600 hover:underline"
              onClick={() => navigate(`/circuits/${c.id}`)}
            >
              {c.circuitNumber}
            </button>
          ))}
        </div>
      </div>
    ) : (
      <>
        <p className="text-sm text-slate-500">
          고객 답변이 오면 눌러 주세요. 수주하면 회선·계약 {quote.circuitCount}
          건이 바로 만들어집니다.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={win}>
            수주
          </button>
          <button
            className="btn-secondary"
            onClick={() => setStatus("실주", "고객 답변: 실주")}
          >
            실주
          </button>
          <button
            className="btn-secondary"
            onClick={() => setStatus("보류", "고객 답변: 보류")}
          >
            보류
          </button>
        </div>
      </>
    );
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <p className="section-label">{quote.quoteNumber}</p>
          <h3 className="mt-1 text-2xl font-bold">{customer?.name}</h3>
        </div>
        <button
          className="text-sm text-slate-400 hover:text-red-700 hover:underline"
          onClick={() => setConfirm(true)}
        >
          견적 삭제
        </button>
      </div>
      {closed && (
        <div className="notice mb-3 flex flex-wrap items-center justify-between gap-2">
          <span>
            <b>{quote.status}</b>(으)로 정리한 견적입니다.
          </span>
          <button
            className="font-semibold text-steel-600 hover:underline"
            onClick={() =>
              setStatus(
                replied && !infeasible ? "견적제출" : "기술검토",
                "다시 진행",
              )
            }
          >
            다시 진행하기
          </button>
        </div>
      )}
      <ol className="space-y-2">
        {steps.map((step, index) => {
          const open = shown === index;
          const isCurrent = current === index;
          return (
            <li
              key={step.label}
              className={`surface-card ${isCurrent ? "border-burgundy-300" : ""}`}
            >
              <button
                aria-expanded={open}
                className="flex w-full items-center gap-3 px-5 py-3.5 text-left"
                onClick={() =>
                  setPicked({ step: open ? -1 : index, at: current })
                }
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${step.done ? "bg-steel-600 text-white" : isCurrent ? "bg-signal text-white" : "bg-slate-200 text-slate-500"}`}
                >
                  {step.done ? "✓" : index + 1}
                </span>
                <span
                  className={`font-bold ${isCurrent ? "text-signal" : step.done ? "" : "text-slate-400"}`}
                >
                  {step.label}
                </span>
                {isCurrent && (
                  <span className="rounded bg-burgundy-50 px-1.5 py-0.5 text-[11px] font-bold text-signal">
                    지금 할 일
                  </span>
                )}
                <span className="ml-auto hidden truncate text-sm text-slate-500 sm:inline">
                  {!open && step.summary}
                </span>
                <span className="ml-auto text-slate-400 sm:ml-0">
                  {open ? "⌃" : "⌄"}
                </span>
              </button>
              {open && (
                <div className="border-t border-line px-5 py-4">
                  {body(index)}
                </div>
              )}
            </li>
          );
        })}
      </ol>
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
