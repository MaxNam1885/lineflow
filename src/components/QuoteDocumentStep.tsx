import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { OptionalMoneyInput, won } from "./MoneyInput";
import { QuoteDocumentView } from "./QuoteDocumentView";
import {
  confirmDocument,
  documentsOf,
  draftTerms,
  latestSent,
  recordSent,
  sameOffer,
  sameTerms,
  installFeeText,
} from "../lib/quoteDocument";
import { amountOf, withAmounts } from "../lib/quoteCosts";
import { changeQuoteStatus, QUOTE_VALID_DAYS } from "../lib/quoteManagement";
import { addDays } from "../lib/date";
import { quoteProfitView } from "../lib/quoteProfit";
import { loadProfitRates } from "../lib/profitRates";
import { CONTRACT_MONTHS, type Quote, type TechRequest } from "../types";

/**
 * 고객 견적서 단계. 세 동작을 따로 다룬다.
 *   초안 편집  → 지금 견적의 조건을 고친다 (아무 버전도 생기지 않는다)
 *   문서 확정  → 그때의 조건을 v1, v2… 로 담아 둔다 (다시 받아도 버전이 늘지 않는다)
 *   발송 기록  → 실제로 보낸 버전을 골라 발송일과 다음 연락일을 적는다
 */
export function QuoteDocumentStep({
  quote,
  customerName,
  request,
}: {
  quote: Quote;
  customerName: string;
  request?: TechRequest;
}) {
  const { data, dispatch, today } = useApp();
  const navigate = useNavigate();
  const documents = documentsOf(data.quoteDocuments ?? [], quote.id);
  const last = documents[documents.length - 1];
  const sent = latestSent(documents, quote.id);
  const rates = useMemo(() => loadProfitRates(window.localStorage), []);

  // 초안: 지금 견적 값에서 시작한다.
  const [months, setMonths] = useState(quote.contractMonths);
  const [price, setPrice] = useState(amountOf(quote, "monthlyPrice"));
  const [installFee, setInstallFee] = useState<number | null>(
    quote.installFee ?? null,
  );
  const [conditions, setConditions] = useState(quote.offerConditions ?? "");
  const [validUntil, setValidUntil] = useState("");
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState("");
  // 발송 기록 입력
  const [sending, setSending] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(today);
  const [nextContact, setNextContact] = useState(addDays(today, 7));

  /** 초안을 넣은 견적 */
  const drafted: Quote = {
    ...withAmounts(quote, { monthlyPrice: price }),
    contractMonths: months,
    installFee,
    offerConditions: conditions,
  };
  // 유효기한을 직접 고르지 않았으면: 마지막 버전과 조건이 같을 땐 그 유효기한, 바뀌었으면 오늘부터 4주.
  const offer = draftTerms(drafted, customerName, "");
  const defaultValid =
    last && sameOffer(offer, last)
      ? last.validUntil
      : addDays(today, QUOTE_VALID_DAYS);
  const terms = { ...offer, validUntil: validUntil || defaultValid };
  const unchanged = Boolean(last && sameTerms(terms, last));
  const internalCost = amountOf(quote, "investmentCost", request);
  const dirty =
    months !== quote.contractMonths ||
    price !== amountOf(quote, "monthlyPrice") ||
    installFee !== (quote.installFee ?? null) ||
    conditions !== (quote.offerConditions ?? "");
  const flags = quoteProfitView(
    drafted,
    request,
    rates,
    data.targetMargin,
  ).flags;

  const saveDraft = () => {
    dispatch({ type: "upsertQuote", quote: { ...drafted, updatedAt: today } });
    setMessage("초안을 저장했습니다. 아직 확정된 버전은 아닙니다.");
  };
  const confirm = () => {
    if (terms.validUntil < today) {
      setMessage("유효기한이 오늘보다 앞입니다. 날짜를 확인해 주세요.");
      return;
    }
    try {
      const result = confirmDocument(data.quoteDocuments ?? [], terms, today);
      if (!result.created) {
        setMessage(`v${result.document.version}과 같은 조건입니다.`);
        return;
      }
      // 견적서와 견적을 한 번에 저장한다.
      dispatch({
        type: "confirmQuoteDocument",
        document: result.document,
        quote: { ...drafted, updatedAt: today },
      });
      setValidUntil("");
      setMessage(
        `v${result.document.version}을 확정했습니다. 아래 이력에서 PDF를 받고, 보낸 뒤 발송일을 기록해 주세요.`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "확정하지 못했습니다.",
      );
    }
  };
  const saveSent = (documentId: string) => {
    const target = documents.find((document) => document.id === documentId);
    if (!target || !sentAt) return;
    // 보냈으면 고객 답변을 기다리는 상태로 넘기고, 다음 연락일을 견적에 적는다.
    const moved = ["견적요청", "기술검토"].includes(quote.status)
      ? changeQuoteStatus(
          quote,
          "견적제출",
          `견적서 v${target.version} 발송`,
          "LineFlow",
          today,
        )
      : quote;
    dispatch({
      type: "recordDocumentSent",
      document: recordSent(target, sentAt, nextContact),
      quote: {
        ...moved,
        quoteDate: target.issuedAt,
        lastContactDate: sentAt,
        nextFollowUpDate: nextContact,
        updatedAt: today,
      },
    });
    setSending(null);
    setMessage(`v${target.version} 발송일을 기록했습니다.`);
  };

  const submittedWithoutRecord =
    !documents.length &&
    ["견적제출", "협상중", "수주", "실주", "보류"].includes(quote.status);
  const facts: Array<[string, string]> = sent
    ? [
        ["최신 발송본", `v${sent.version}`],
        ["마지막 발송일", sent.sentAt ?? "-"],
        ["유효기한", sent.validUntil],
        ["다음 연락일", quote.nextFollowUpDate || "기한 미지정"],
      ]
    : [
        [
          "최신 발송본",
          submittedWithoutRecord
            ? "발송 이력 미기록"
            : documents.length
              ? "확정만 하고 아직 보내지 않음"
              : "없음",
        ],
        ["마지막 발송일", submittedWithoutRecord ? "발송 이력 미기록" : "-"],
        ["유효기한", last?.validUntil ?? "-"],
        ["다음 연락일", quote.nextFollowUpDate || "기한 미지정"],
      ];

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 rounded-md bg-slate-50 p-4 text-sm sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="mt-0.5 font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      {submittedWithoutRecord && (
        <p className="mt-2 text-xs text-slate-500">
          이 견적은 발송본을 기록하기 전에 제출된 건입니다. 지금 조건으로
          견적서를 확정하면 이후부터 이력이 남습니다.
        </p>
      )}

      <h5 className="mt-5 text-sm font-bold">
        {last ? `수정본 초안 (다음 버전 v${last.version + 1})` : "초안 (v1)"}
      </h5>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <label>
          <span className="label">제안 약정기간</span>
          <select
            aria-label="제안 약정기간"
            className="input"
            value={months}
            onChange={(event) => setMonths(Number(event.target.value))}
          >
            {[...new Set([...CONTRACT_MONTHS, quote.contractMonths])]
              .sort((a, b) => a - b)
              .map((value) => (
                <option key={value} value={value}>
                  {value}개월
                </option>
              ))}
          </select>
        </label>
        <label>
          <span className="label">회선당 월 요금</span>
          <OptionalMoneyInput
            aria-label="견적서 회선당 월 요금"
            value={price}
            onChange={setPrice}
          />
        </label>
        <label>
          <span className="label">고객 청구 설치비 (견적 전체 · 1회)</span>
          <OptionalMoneyInput
            aria-label="고객 청구 설치비"
            value={installFee}
            onChange={setInstallFee}
            placeholder="별도 협의"
          />
        </label>
        <label>
          <span className="label">유효기한</span>
          <input
            aria-label="견적 유효기한"
            type="date"
            className="input"
            value={terms.validUntil}
            onChange={(event) => setValidUntil(event.target.value)}
          />
        </label>
        <label className="sm:col-span-4">
          <span className="label">제공 조건 (견적서에 그대로 들어갑니다)</span>
          <textarea
            aria-label="제공 조건"
            className="input h-auto py-2"
            rows={2}
            placeholder="예: 개통 후 익월부터 과금, 장비는 임대 제공"
            value={conditions}
            onChange={(event) => setConditions(event.target.value)}
          />
        </label>
      </div>
      <dl className="mt-3 grid gap-2 rounded-lg border border-line bg-chrome p-3 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="font-bold text-ink">
            고객 청구 설치비 · 견적서에 나감
          </dt>
          <dd className="mt-0.5 text-sage-600">
            <b className="text-ink">{installFeeText(installFee)}</b> · 견적
            전체에 한 번 청구 (VAT 별도). {quote.circuitCount}회선이어도 곱하지
            않습니다. 빈칸은 별도 협의, 0은 설치비 없음.
          </dd>
        </div>
        <div>
          <dt className="font-bold text-ink">기술팀 투자비 · 사내에서만 봄</dt>
          <dd className="mt-0.5 text-sage-600">
            <b className="text-ink">
              {internalCost === null ? "미입력" : won(internalCost)}
            </b>{" "}
            · 견적 전체의 내부 구축 원가. 수익률 계산에만 쓰고 견적서·PDF에는
            나오지 않습니다. 설치비 칸에 자동으로 들어가지 않습니다.
          </dd>
        </div>
      </dl>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        전체 월 요금{" "}
        <b className="text-ink">
          {price === null
            ? "미정"
            : `${won(price * quote.circuitCount)} (${quote.circuitCount}회선, VAT 별도)`}
        </b>
        {flags.map((flag) => (
          <span
            key={flag.text}
            className={`rounded px-1.5 py-0.5 font-bold ${flag.tone === "red" ? "bg-red-50 text-red-700" : flag.tone === "orange" ? "bg-orange-50 text-orange-700" : "bg-slate-100 text-slate-600"}`}
          >
            {flag.text}
          </span>
        ))}
        {flags.length > 0 && <span>(사내 화면에만 보이는 표시입니다)</span>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          className="btn-primary"
          disabled={price === null || unchanged}
          onClick={confirm}
        >
          {unchanged && last
            ? `v${last.version}과 같은 조건`
            : `v${(last?.version ?? 0) + 1} 확정`}
        </button>
        <button className="btn-secondary" onClick={() => setPreview(!preview)}>
          {preview ? "미리보기 닫기" : "미리보기"}
        </button>
        {dirty && (
          <button
            className="text-sm font-semibold text-sage-600 hover:underline"
            onClick={saveDraft}
          >
            초안만 저장
          </button>
        )}
      </div>
      {message && (
        <p role="status" className="notice mt-3">
          {message}
        </p>
      )}
      {preview && (
        <div className="mt-4 rounded-lg bg-slate-100 p-3">
          <p className="mb-2 text-xs font-semibold text-slate-500">
            초안 미리보기 · 확정 전에는 버전이 생기지 않습니다
          </p>
          <QuoteDocumentView terms={terms} versionLabel="초안" issuedAt="" />
        </div>
      )}

      <h5 className="mt-6 text-sm font-bold">버전 이력</h5>
      {documents.length ? (
        <div className="mt-2 overflow-x-auto">
          <table className="data-table min-w-[620px] [&_td]:px-3 [&_th]:px-3">
            <thead>
              <tr>
                <th>버전</th>
                <th>발행일</th>
                <th>약정</th>
                <th className="text-right">회선당 월 요금</th>
                <th className="text-right">설치비 (전체 1회)</th>
                <th>유효기한</th>
                <th>발송일</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...documents].reverse().map((document) => (
                <tr key={document.id}>
                  <td className="font-bold">
                    v{document.version}
                    {sent?.id === document.id && (
                      <span className="ml-1 text-xs text-signal">
                        최신 발송
                      </span>
                    )}
                  </td>
                  <td>{document.issuedAt}</td>
                  <td>{document.contractMonths}개월</td>
                  <td className="text-right tabular-nums">
                    {won(document.monthlyPrice)}
                  </td>
                  <td className="whitespace-nowrap text-right tabular-nums">
                    {installFeeText(document.installFee)}
                  </td>
                  <td>{document.validUntil}</td>
                  <td>
                    {document.sentAt ?? (
                      <span className="text-slate-400">보내지 않음</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-right">
                    <button
                      className="font-semibold text-sage-600 hover:underline"
                      onClick={() =>
                        navigate(
                          `/quotes/${quote.id}/documents/${document.version}`,
                        )
                      }
                    >
                      열기·PDF
                    </button>
                    <button
                      className="ml-3 font-semibold text-signal hover:underline"
                      onClick={() => {
                        setSending(document.id);
                        setSentAt(document.sentAt ?? today);
                        setNextContact(
                          document.nextContactDate ?? addDays(today, 7),
                        );
                      }}
                    >
                      {document.sentAt ? "발송일 고치기" : "발송 기록"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-400">
          아직 확정한 견적서가 없습니다.
        </p>
      )}
      {sending && (
        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-md border border-teal-200 bg-teal-50/50 p-4">
          <p className="w-full text-sm font-bold">
            v{documents.find((d) => d.id === sending)?.version} 발송 기록
          </p>
          <label>
            <span className="label">실제 발송일</span>
            <input
              aria-label="실제 발송일"
              type="date"
              className="input"
              value={sentAt}
              max={today}
              onChange={(event) => setSentAt(event.target.value)}
            />
          </label>
          <label>
            <span className="label">다음 연락일</span>
            <input
              aria-label="다음 연락일"
              type="date"
              className="input"
              value={nextContact}
              onChange={(event) => setNextContact(event.target.value)}
            />
          </label>
          <button
            className="btn-primary"
            disabled={!sentAt}
            onClick={() => saveSent(sending)}
          >
            발송 기록 저장
          </button>
          <button
            className="text-sm font-semibold text-sage-600 hover:underline"
            onClick={() => setSending(null)}
          >
            취소
          </button>
        </div>
      )}
    </>
  );
}
