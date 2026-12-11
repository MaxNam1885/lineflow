import { useState } from "react";
import { useApp } from "../context/AppContext";
import { OptionalMoneyInput, won } from "./MoneyInput";
import {
  applyTechReply,
  buildTechRequestMail,
  createTechRequest,
} from "../lib/techRequest";
import { parseTechReply, TECH_REPLY_EXAMPLE } from "../lib/techReplyParser";
import { changeQuoteStatus } from "../lib/quoteManagement";
import { downloadSurveyRequest } from "../lib/surveyRequestSheet";
import type { Quote, TechReplyResult, TechRequest } from "../types";

const RESULTS: TechReplyResult[] = ["가능", "조건부가능", "불가"];
const LINE_KINDS = ["포설", "가공", "코어임차", "회선임차"] as const;
const PARTS = [
  ["transmission", "전송 투자비"],
  ["ip", "IP 투자비"],
  ["line", "선로 투자비"],
] as const;
type PartKey = (typeof PARTS)[number][0];

/** 2단계: 기술팀에 투자비 요청 보내기. 보내거나 복사하면 다음 단계로 넘어간다. */
/** 두 날짜(YYYY-MM-DD) 사이의 일수 */
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export function TechSendStep({
  quote,
  customerName,
  request,
}: {
  quote: Quote;
  customerName: string;
  request?: TechRequest;
}) {
  const { data, dispatch, today, user } = useApp();
  const [excelError, setExcelError] = useState("");
  if (!request)
    return (
      <button
        className="btn-primary"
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
        요청 글 만들기
      </button>
    );

  const mail = buildTechRequestMail(quote, customerName, request);
  const markSent = () =>
    dispatch({
      type: "upsertTechRequest",
      request: { ...request, delivery: "메일 창" },
    });
  return (
    <>
      <div className="rounded-md bg-slate-50 p-4 text-sm">
        <p className="font-semibold">{mail.subject}</p>
        <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-700">
          {mail.body}
        </pre>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          className="btn-secondary"
          onClick={() => {
            setExcelError("");
            downloadSurveyRequest({
              quote,
              customer: data.customers.find(
                (customer) => customer.id === quote.customerId,
              ),
              today,
              requester: user ?? "",
              department: "",
            }).catch(() =>
              setExcelError("엑셀 파일을 만들지 못했습니다. 다시 눌러 주세요."),
            );
          }}
        >
          실사의뢰요청서 엑셀 받기
        </button>
        <a
          className="btn-primary"
          href={`mailto:?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`}
          onClick={markSent}
        >
          메일로 보내기
        </a>
        <button
          className="btn-secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(
              `${mail.subject}\n\n${mail.body}`,
            );
            markSent();
          }}
        >
          복사해서 직접 보냈어요
        </button>
      </div>
      <p className="sub-text mt-2">
        엑셀에는 고객사·상하위국 주소·상품·규격·회선 수·약정이 채워져 나옵니다.
        받은 파일을 메일에 붙여 보내세요. 회선료·원가 같은 사내 금액은 들어가지
        않습니다.
      </p>
      {excelError && (
        <p role="alert" className="mt-1 text-[13px] font-semibold text-red-700">
          {excelError}
        </p>
      )}
    </>
  );
}

/** 3단계: 회신 글을 붙여 넣으면 금액을 채운다. 확인하고 저장하면 수익률 단계로 넘어간다. */
export function TechReplyStep({
  quote,
  request,
}: {
  quote: Quote;
  request: TechRequest;
}) {
  const { dispatch, today } = useApp();
  const [text, setText] = useState("");
  const [result, setResult] = useState<TechReplyResult>("가능");
  // 빈칸은 회신에 없던 항목이고 0은 0원이다.
  const [parts, setParts] = useState<Record<PartKey, number | null>>({
    transmission: null,
    ip: null,
    line: null,
  });
  const [lineType, setLineType] =
    useState<NonNullable<TechRequest["lineType"]>>("포설");
  const [condition, setCondition] = useState("");
  const [filled, setFilled] = useState<string[] | null>(null);
  const [manual, setManual] = useState(false);
  const [error, setError] = useState("");
  const cost = (parts.transmission ?? 0) + (parts.ip ?? 0) + (parts.line ?? 0);
  const anyEntered = Object.values(parts).some((value) => value !== null);

  if (request.status === "회신")
    return (
      <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
        {[
          ["구성 가능 여부", request.result],
          [
            "투자비 합계",
            request.investmentCost === undefined
              ? "해당 없음"
              : won(request.investmentCost),
          ],
          ...(request.investmentBreakdown
            ? PARTS.map(([key, label]) => [
                label,
                won(request.investmentBreakdown![key]),
              ])
            : []),
          ...(request.lineType ? [["선로구분", request.lineType]] : []),
          ["조건·사유", request.condition || "-"],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-slate-400">{label}</dt>
            <dd className="mt-1 font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    );

  const fill = () => {
    const parsed = parseTechReply(text);
    if (parsed.result) setResult(parsed.result);
    if (parsed.lineType) setLineType(parsed.lineType);
    setParts((current) => ({ ...current, ...parsed.breakdown }));
    setFilled(parsed.missing);
    setError("");
  };
  const save = () => {
    if (result !== "불가" && !anyEntered) {
      setError(
        "투자비를 한 칸 이상 입력해 주세요. 투자비가 없으면 0을 넣고, 구성이 안 되면 불가를 골라 주세요.",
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
        {
          result,
          investmentCost: cost,
          condition,
          breakdown: {
            transmission: parts.transmission ?? 0,
            ip: parts.ip ?? 0,
            line: parts.line ?? 0,
          },
          lineType,
        },
        today,
      );
      dispatch({ type: "upsertQuote", quote: applied.quote });
      dispatch({ type: "upsertTechRequest", request: applied.request });
    } catch {
      setError("투자비는 0 이상의 숫자로 입력해 주세요.");
    }
  };

  return (
    <>
      <p className="text-sm text-slate-500">
        요청일 {request.requestedAt} · 회신 희망일 {request.dueDate}
        {request.dueDate < today && (
          <b className="ml-2 text-red-700">
            회신이 {daysBetween(request.dueDate, today)}일 늦어지고 있습니다
          </b>
        )}
      </p>
      <textarea
        aria-label="기술팀 회신 글"
        className="input mt-3 h-28 py-2"
        placeholder="기술팀 회신 메일 글을 여기에 붙여 넣으세요."
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={!text.trim()} onClick={fill}>
          금액 자동으로 채우기
        </button>
        <button
          className="btn-secondary"
          onClick={() => setText(TECH_REPLY_EXAMPLE)}
        >
          예시 글 넣기
        </button>
        {!filled && !manual && (
          <button className="btn-secondary" onClick={() => setManual(true)}>
            직접 입력하기
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-slate-400">
        이 글은 브라우저 안에서만 읽고 어디로도 보내지 않습니다.
      </p>
      {filled && (
        <p role="status" className="notice mt-3">
          {filled.length
            ? `글에서 못 찾은 항목: ${filled.join(", ")}. 아래에서 직접 넣어 주세요.`
            : "모든 항목을 채웠습니다. 아래 값을 확인해 주세요."}
        </p>
      )}
      {(filled || manual) && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PARTS.map(([key, label]) => (
              <label key={key}>
                <span className="label">{label}</span>
                <OptionalMoneyInput
                  aria-label={label}
                  value={parts[key]}
                  onChange={(value) => setParts({ ...parts, [key]: value })}
                  disabled={result === "불가"}
                  placeholder={result === "불가" ? "해당 없음" : "미입력"}
                />
              </label>
            ))}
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
              <span className="label">선로구분</span>
              <select
                aria-label="선로구분"
                className="input"
                value={lineType}
                disabled={result === "불가"}
                onChange={(event) =>
                  setLineType(event.target.value as typeof lineType)
                }
              >
                {LINE_KINDS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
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
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="btn-primary" onClick={save}>
              회신 저장하고 수익률 보기
            </button>
            {result !== "불가" && (
              <span className="text-sm text-slate-600">
                투자비 합계 <b>{won(cost)}</b>
              </span>
            )}
          </div>
        </>
      )}
    </>
  );
}
