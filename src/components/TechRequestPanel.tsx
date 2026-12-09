import { useState } from "react";
import { useApp } from "../context/AppContext";
import { Badge } from "./Badge";
import { MoneyInput, won } from "./MoneyInput";
import {
  applyTechReply,
  buildTechRequestMail,
  createTechRequest,
} from "../lib/techRequest";
import { changeQuoteStatus } from "../lib/quoteManagement";
import type { Quote, TechReplyResult } from "../types";

const RESULTS: TechReplyResult[] = ["가능", "조건부가능", "불가"];

/** 견적 상세에서 기술팀 투자비 요청과 회신을 다룬다. */
export function TechRequestPanel({
  quote,
  customerName,
}: {
  quote: Quote;
  customerName: string;
}) {
  const { data, dispatch, today } = useApp();
  const request = (data.techRequests ?? []).find(
    (item) => item.quoteId === quote.id,
  );
  const [result, setResult] = useState<TechReplyResult>("가능");
  const [cost, setCost] = useState(0);
  const [condition, setCondition] = useState("");
  const [error, setError] = useState("");

  if (!request)
    return (
      <section className="surface-card mt-6 p-6">
        <h4 className="font-bold">기술팀 투자비 요청</h4>
        <p className="mt-2 text-sm text-slate-500">
          아직 기술팀에 요청하지 않은 견적입니다.
        </p>
        <button
          className="btn-primary mt-4"
          onClick={() => {
            const created = createTechRequest(
              quote,
              data.techRequests ?? [],
              today,
              crypto.randomUUID(),
            );
            if (!created) return;
            dispatch({ type: "upsertTechRequest", request: created });
            if (quote.status === "견적요청")
              dispatch({
                type: "upsertQuote",
                quote: changeQuoteStatus(
                  quote,
                  "기술검토",
                  "기술팀 투자비 요청",
                  "LineFlow",
                  today,
                ),
              });
          }}
        >
          기술팀에 투자비 요청
        </button>
      </section>
    );

  const mail = buildTechRequestMail(quote, customerName, request);
  const overdue = request.status === "요청" && request.dueDate < today;
  const saveReply = () => {
    if (result !== "불가" && cost <= 0) {
      setError(
        "투자비를 입력해 주세요. 투자비가 없으면 0 대신 불가 여부를 확인해 주세요.",
      );
      return;
    }
    if (result === "조건부가능" && !condition.trim()) {
      setError("조건부가능이면 조건을 적어 주세요.");
      return;
    }
    try {
      const applied = applyTechReply(
        quote,
        request,
        { result, investmentCost: cost, condition },
        today,
      );
      dispatch({ type: "upsertQuote", quote: applied.quote });
      dispatch({ type: "upsertTechRequest", request: applied.request });
      setError("");
    } catch {
      setError("투자비는 0 이상의 숫자로 입력해 주세요.");
    }
  };

  return (
    <section className="surface-card mt-6 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-bold">기술팀 투자비 요청</h4>
        {request.status === "회신" ? (
          <Badge
            tone={
              request.result === "불가"
                ? "red"
                : request.result === "조건부가능"
                  ? "orange"
                  : "green"
            }
          >
            회신 · {request.result}
          </Badge>
        ) : (
          <Badge tone={overdue ? "red" : "blue"}>
            {overdue ? "회신 지연" : "회신 대기"}
          </Badge>
        )}
        <Badge tone="gray">
          {request.delivery === "메일 창" ? "메일 창으로 보냄" : "미발송"}
        </Badge>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        요청일 {request.requestedAt} · 회신 희망일 {request.dueDate}
        {request.repliedAt ? ` · 회신일 ${request.repliedAt}` : ""}
      </p>

      {request.status === "요청" ? (
        <>
          <div className="mt-4 rounded-md bg-slate-50 p-4 text-sm">
            <p className="font-semibold">{mail.subject}</p>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-700">
              {mail.body}
            </pre>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              className="btn-secondary"
              href={`mailto:?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`}
              onClick={() =>
                dispatch({
                  type: "upsertTechRequest",
                  request: { ...request, delivery: "메일 창" },
                })
              }
            >
              메일 창으로 보내기
            </a>
            <button
              className="btn-secondary"
              onClick={() =>
                void navigator.clipboard?.writeText(
                  `${mail.subject}\n\n${mail.body}`,
                )
              }
            >
              내용 복사
            </button>
          </div>

          <div className="mt-6 border-t border-line pt-5">
            <p className="text-sm font-semibold">기술팀 회신 입력</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label>
                <span className="label">구성 가능 여부</span>
                <select
                  aria-label="구성 가능 여부"
                  className="input"
                  value={result}
                  onChange={(event) =>
                    setResult(event.target.value as TechReplyResult)
                  }
                >
                  {RESULTS.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">투자비</span>
                <MoneyInput
                  aria-label="회신 투자비"
                  value={cost}
                  onChange={setCost}
                  disabled={result === "불가"}
                  placeholder={result === "불가" ? "해당 없음" : "0"}
                />
              </label>
              <label>
                <span className="label">조건·사유</span>
                <input
                  aria-label="조건·사유"
                  className="input"
                  value={condition}
                  onChange={(event) => setCondition(event.target.value)}
                  placeholder="예: 관로 신설 필요"
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <button className="btn-primary mt-3" onClick={saveReply}>
              회신 저장
            </button>
          </div>
        </>
      ) : (
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-400">구성 가능 여부</dt>
            <dd className="mt-1 font-medium">{request.result}</dd>
          </div>
          <div>
            <dt className="text-slate-400">투자비</dt>
            <dd className="mt-1 font-medium">
              {request.investmentCost === undefined
                ? "해당 없음"
                : won(request.investmentCost)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">조건·사유</dt>
            <dd className="mt-1 font-medium">{request.condition || "-"}</dd>
          </div>
        </dl>
      )}
      {request.status === "회신" && request.result === "불가" && (
        <p className="mt-3 text-sm text-red-700">
          구성 불가로 회신되었습니다. 견적 조건을 바꾸거나 상태를 보류·실주로
          정리해 주세요.
        </p>
      )}
    </section>
  );
}
