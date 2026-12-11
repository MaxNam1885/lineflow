import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { QuoteProfitPanel } from "../components/QuoteProfitPanel";
import { QuoteDocumentStep } from "../components/QuoteDocumentStep";
import { TechReplyStep, TechSendStep } from "../components/QuoteSteps";
import { circuitSlots, planCircuitsForQuote } from "../lib/workflows";
import { changeQuoteStatus } from "../lib/quoteManagement";
import { quoteStage, STAGE_LABELS } from "../lib/quoteStage";
import { amountsOf, withAmounts } from "../lib/quoteCosts";
import { paybackText, quoteProfitView } from "../lib/quoteProfit";
import { loadProfitRates } from "../lib/profitRates";
import { documentsOf, latestSent } from "../lib/quoteDocument";
import { addDays } from "../lib/date";
import { RfpAwardStep, RfpPanel } from "../components/RfpPanel";
import {
  currentSelection,
  emptyRfp,
  money as rfpMoney,
  expectedContractCount,
  selectionTotal,
  syncQuoteFromRfp,
} from "../lib/rfp";
import type { Quote, QuoteStatus } from "../types";

/**
 * 견적 한 건을 실제 업무 순서대로 보여 준다.
 * 위에는 어떤 건인지(고객사·회선 조건·지금 할 일), 아래에는 여섯 단계.
 * 지금 할 단계만 펼치고, 끝난 단계는 다시 확인할 정보를 한 줄로 남긴다.
 */
export function QuoteDetailPage() {
  const { id } = useParams();
  const { data, dispatch, today, user } = useApp();
  const navigate = useNavigate();
  const quote = data.quotes.find((q) => q.id === id);
  const [confirm, setConfirm] = useState(false);
  const [picked, setPicked] = useState<{ step: number; at: number } | null>(
    null,
  );
  const [holding, setHolding] = useState(false);
  const [holdReason, setHoldReason] = useState("");
  const [holdUntil, setHoldUntil] = useState("");
  const [linkPick, setLinkPick] = useState<Record<number, string>>({});
  const [wonVersion, setWonVersion] = useState<number | null>(null);
  const rates = useMemo(() => loadProfitRates(window.localStorage), []);
  if (!quote)
    return (
      <div className="mx-auto max-w-3xl">
        <p>견적을 찾을 수 없습니다.</p>
        <Link to="/quotes" className="link mt-3 inline-block">
          견적 목록으로
        </Link>
      </div>
    );
  const customer = data.customers.find((c) => c.id === quote.customerId);
  const request = (data.techRequests ?? []).find(
    (item) => item.quoteId === quote.id,
  );
  const documents = documentsOf(data.quoteDocuments ?? [], quote.id);
  const sentDocument = latestSent(documents, quote.id);
  const amounts = amountsOf(quote, request);
  const profit = quoteProfitView(quote, request, rates, data.targetMargin);
  const stage = quoteStage(quote, request, today);
  const slots = circuitSlots(quote, data.circuits);
  // 여러 구간 요청이면 계약 수는 채택한 구간 수다.
  const rfpContracts = data.circuits.filter(
    (circuit) => circuit.linkedQuoteId === quote.id,
  ).length;
  const rfpTotal = quote.rfp
    ? selectionTotal(quote.rfp, currentSelection(quote.rfp))
    : null;
  const scopeNote = rfpTotal
    ? `${rfpTotal.lines.map((line) => line.segment.name).join(" + ") || "구간 없음"} · ${rfpTotal.option?.name ?? "가격안 없음"} · ${rfpTotal.option?.currency ?? ""}`
    : undefined;
  /** 구간 하나짜리 견적을 여러 구간 요청으로 넓힌다. 지금 값이 첫 구간과 첫 가격안이 된다. */
  const widen = () =>
    save(
      syncQuoteFromRfp({
        ...quote,
        rfp: {
          ...emptyRfp(quote.createdAt),
          segments: [
            {
              id: "s1",
              name: "구간 1",
              service: quote.productType,
              aEnd: quote.parentAddress,
              zEnd: quote.childAddress,
              quantity: quote.circuitCount,
              unit: "회선",
              bandwidth: quote.specification,
              role: "필수",
              status: "접수",
            },
          ],
          options: [
            {
              id: "o1",
              name: `${quote.contractMonths}개월`,
              kind: "기본",
              contractType: "임대",
              contractMonths: quote.contractMonths,
              currency: "KRW",
            },
          ],
          prices: [
            {
              segmentId: "s1",
              optionId: "o1",
              basis: "per 회선",
              perUnit: true,
              mrc: amounts.monthlyPrice,
              nrc: quote.installFee ?? null,
              tax: "별도",
              monthlyCost: amounts.monthlyCost,
            },
          ],
        },
      }),
    );
  const linkedCount = slots.filter((slot) => slot.circuit).length;
  const missingCount = slots.filter((slot) => !slot.circuit).length;

  const replied = request?.status === "회신";
  const infeasible = replied && request?.result === "불가";
  const submitted = ["견적제출", "협상중", "수주"].includes(quote.status);
  const closed = quote.status === "실주" || quote.status === "보류";
  const won_ = quote.status === "수주";

  const save = (next: Quote) =>
    dispatch({ type: "upsertQuote", quote: { ...next, updatedAt: today } });
  const setStatus = (
    status: QuoteStatus,
    reason: string,
    extra: Partial<Quote> = {},
  ) =>
    save({
      ...changeQuoteStatus(quote, status, reason, user ?? "LineFlow", today),
      ...extra,
    });
  // 고객이 받아들인 견적서 버전. 고르지 않으면 가장 나중에 보낸 버전(없으면 마지막 버전).
  const acceptedDocument =
    documents.find((document) => document.version === wonVersion) ??
    sentDocument ??
    documents[documents.length - 1];
  /** 회선 한 개에 들어갈 계약 조건: 회선 1개의 월 단가. 요금과 버전은 같은 견적서에서 가져온다. */
  const circuitTerms = {
    monthlyPrice: acceptedDocument?.monthlyPrice ?? amounts.monthlyPrice ?? 0,
    monthlyCost: amounts.monthlyCost ?? undefined,
    documentVersion: acceptedDocument?.version,
  };
  // 수주: 상태 변경과 회선 만들기를 한 번에 저장한다. 다시 눌러도 회선이 늘지 않는다.
  const win = () => {
    // 견적의 금액·약정을 고객이 받아들인 견적서 버전에 맞춘다.
    const accepted = acceptedDocument
      ? withAmounts(
          { ...quote, contractMonths: acceptedDocument.contractMonths },
          { monthlyPrice: acceptedDocument.monthlyPrice },
        )
      : quote;
    const wonQuote: Quote = {
      ...changeQuoteStatus(
        accepted,
        "수주",
        acceptedDocument
          ? `고객 수주 확정 (견적서 v${acceptedDocument.version})`
          : "고객 수주 확정",
        user ?? "LineFlow",
        today,
      ),
      wonAt: quote.wonAt ?? today,
      updatedAt: today,
    };
    dispatch({
      type: "addCircuitsForQuote",
      quote: wonQuote,
      circuits: planCircuitsForQuote(
        wonQuote,
        data.circuits,
        today,
        circuitTerms,
      ),
    });
  };
  const createMissing = (lineNo?: number) =>
    dispatch({
      type: "addCircuitsForQuote",
      quote,
      circuits: planCircuitsForQuote(
        quote,
        data.circuits,
        today,
        circuitTerms,
      ).filter((circuit) => !lineNo || circuit.quoteLineNo === lineNo),
    });
  /** 이 고객사의 회선 가운데 아직 어떤 견적에도 연결되지 않은 것 */
  const linkable = data.circuits.filter(
    (circuit) =>
      circuit.customerId === quote.customerId && !circuit.linkedQuoteId,
  );

  // 실주·보류로 멈춘 견적은 멈추기 전에 어디까지 갔는지로 끝난 단계를 칠한다.
  const reached = !closed
    ? stage.current
    : sentDocument
      ? 5
      : replied && quote.priceDecidedAt
        ? 4
        : replied
          ? 3
          : request?.delivery === "메일 창"
            ? 2
            : 1;
  const done = (index: number) => reached > index;
  const summaries = [
    `요청 ${quote.createdAt} · ${quote.parentAddress || "상위국 미입력"} ↔ ${quote.childAddress || "하위국 미입력"}`,
    request
      ? request.delivery === "메일 창" || replied
        ? `${request.requestedAt} 요청 · 보냄`
        : "아직 보내지 않음"
      : "요청 없음",
    replied
      ? `${request?.repliedAt ?? ""} 회신 · ${request?.result}${request?.investmentCost === undefined ? "" : ` · 투자비 ${won(request.investmentCost)}`}`
      : request
        ? `회신기한 ${request.dueDate}`
        : "",
    amounts.monthlyPrice === null
      ? "금액 미정"
      : `회선당 월 ${won(amounts.monthlyPrice)}${profit.result ? ` · 약정 ${quote.contractMonths}개월 · 투자회수 ${paybackText(profit.result, quote.contractMonths)}` : ` · ${profit.basis}`}`,
    sentDocument
      ? `v${sentDocument.version} · ${sentDocument.sentAt} 발송 · 유효 ${sentDocument.validUntil}`
      : documents.length
        ? `v${documents[documents.length - 1].version} 확정 · 아직 보내지 않음`
        : submitted || closed
          ? "발송 이력 미기록"
          : "",
    won_
      ? quote.rfp
        ? `${quote.wonAt ?? ""} 수주 · 계약 ${rfpContracts}/${expectedContractCount(quote)}건`
        : `${quote.wonAt ?? ""} 수주 · 회선 ${linkedCount}/${slots.length} 연결`
      : submitted
        ? `다음 연락일 ${quote.nextFollowUpDate || "기한 미지정"}`
        : closed
          ? quote.status
          : "",
  ];
  const current = stage.current;
  // 직접 펼친 단계는 다음 단계로 넘어가면 잊는다. 수주까지 끝났으면 마지막 단계를 펼쳐 둔다.
  const shown =
    picked && picked.at === current
      ? picked.step
      : won_
        ? STAGE_LABELS.length - 1
        : current;

  const body = (index: number) => {
    if (index === 0)
      return (
        <>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3">
            {(
              [
                ["상품·규격", `${quote.productType} ${quote.specification}`],
                ["회선 수", `${quote.circuitCount}회선`],
                ["약정기간", `${quote.contractMonths}개월`],
                ["상위국", quote.parentAddress || "미입력"],
                ["하위국", quote.childAddress || "미입력"],
                ["요청 등록일", quote.createdAt],
                ["메모", quote.memo || "-"],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="sub-text">{label}</dt>
                <dd className="mt-0.5 font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {quote.requestText && (
            <details className="mt-3">
              <summary className="link cursor-pointer text-[13px]">
                저장해 둔 고객 요청 원문 보기
              </summary>
              <pre className="mt-2 whitespace-pre-wrap rounded-md bg-sage-50 p-3 font-sans text-[13px] text-sage-700">
                {quote.requestText}
              </pre>
            </details>
          )}
          {quote.rfp ? (
            <p className="sub-text mt-4">
              구간·가격안·조건은 위 “요청 구성”에서 고칩니다. 여기 값은 지금
              계산하는 구성의 요약입니다.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                className="btn-secondary"
                onClick={() => navigate(`/quotes/${quote.id}/edit`)}
              >
                요청 내용 수정
              </button>
              {!won_ && (
                <button className="btn-secondary" onClick={widen}>
                  구간·비교안 추가 (여러 구간 요청으로 넓히기)
                </button>
              )}
            </div>
          )}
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
        <p className="sub-text">
          먼저 위 단계에서 기술팀 요청을 만들어 주세요.
        </p>
      );
    if (index === 3)
      return infeasible ? (
        <>
          <p className="font-semibold text-red-700">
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
          // 고른 구성이 바뀌면 입력 칸도 새 값으로 다시 시작한다.
          key={quote.rfp ? `${scopeNote}-${quote.monthlyPrice}` : "single"}
          scopeNote={scopeNote}
          quote={quote}
          request={request}
          actionLabel={
            done(3) || closed ? "바꾼 금액 저장" : "이 금액으로 정하기"
          }
          alwaysShowAction={!done(3) && !closed}
          onAction={(priced) =>
            save(
              done(3) || closed ? priced : { ...priced, priceDecidedAt: today },
            )
          }
        />
      );
    if (index === 4)
      return (
        <QuoteDocumentStep
          quote={quote}
          customerName={customer?.name ?? ""}
          request={request}
        />
      );
    // 고객 답변
    if (won_ && quote.rfp) return <RfpAwardStep quote={quote} />;
    if (won_)
      return (
        <>
          <p className="font-semibold text-teal-800">
            수주했습니다{quote.wonAt ? ` (${quote.wonAt})` : ""}. 회선{" "}
            {linkedCount}/{slots.length}건 연결 · 개통{" "}
            {slots.filter((slot) => slot.circuit?.status === "사용중").length}건
          </p>
          <ul className="mt-3 divide-y divide-sage-100 rounded-lg border border-line">
            {slots.map((slot) => (
              <li
                key={slot.lineNo}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <span className="w-14 text-[13px] font-semibold text-sage-500">
                  {slot.lineNo}번 회선
                </span>
                {slot.circuit ? (
                  <>
                    <Link to={`/circuits/${slot.circuit.id}`} className="link">
                      {slot.circuit.circuitNumber || "회선번호 미정"}
                    </Link>
                    <Badge
                      tone={
                        slot.circuit.status === "사용중"
                          ? "green"
                          : slot.circuit.status === "개통대기"
                            ? "orange"
                            : "gray"
                      }
                    >
                      {slot.circuit.status === "개통대기"
                        ? `개통 대기${slot.circuit.plannedActivationDate ? ` · 예정 ${slot.circuit.plannedActivationDate}` : ""}`
                        : slot.circuit.status === "사용중"
                          ? `개통 ${slot.circuit.activationDate ?? slot.circuit.contractStartDate}`
                          : "해지"}
                    </Badge>
                  </>
                ) : (
                  <>
                    <Badge tone="red">회선 미연결</Badge>
                    <button
                      className="btn-secondary h-9"
                      onClick={() => createMissing(slot.lineNo)}
                    >
                      새 회선 만들기
                    </button>
                    {linkable.length > 0 && (
                      <span className="flex items-center gap-2">
                        <select
                          aria-label={`${slot.lineNo}번 회선에 연결할 기존 회선`}
                          className="input h-9 w-48"
                          value={linkPick[slot.lineNo] ?? ""}
                          onChange={(event) =>
                            setLinkPick({
                              ...linkPick,
                              [slot.lineNo]: event.target.value,
                            })
                          }
                        >
                          <option value="">기존 회선 고르기</option>
                          {linkable.map((circuit) => (
                            <option key={circuit.id} value={circuit.id}>
                              {circuit.circuitNumber || "번호 미정"} ·{" "}
                              {circuit.specification}
                            </option>
                          ))}
                        </select>
                        <button
                          className="btn-secondary h-9"
                          disabled={!linkPick[slot.lineNo]}
                          onClick={() => {
                            const target = data.circuits.find(
                              (circuit) => circuit.id === linkPick[slot.lineNo],
                            );
                            if (!target) return;
                            dispatch({
                              type: "upsertCircuit",
                              circuit: {
                                ...target,
                                linkedQuoteId: quote.id,
                                quoteLineNo: slot.lineNo,
                              },
                            });
                            setLinkPick({ ...linkPick, [slot.lineNo]: "" });
                          }}
                        >
                          연결
                        </button>
                      </span>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {missingCount > 1 && (
            <button
              className="btn-primary mt-3"
              onClick={() => createMissing()}
            >
              빠진 회선 {missingCount}건 모두 만들기
            </button>
          )}
          <p className="sub-text mt-3">
            새 회선은 회선번호 미정·개통 대기로 만들어집니다. 실제 회선번호와
            개통일은 회선 화면에서 넣습니다.
          </p>
        </>
      );
    return (
      <>
        <div className="flex flex-wrap items-end gap-3">
          <label>
            <span className="label">다음 연락일</span>
            <input
              aria-label="다음 연락일"
              type="date"
              className="input w-44"
              value={quote.nextFollowUpDate}
              onChange={(event) =>
                save({ ...quote, nextFollowUpDate: event.target.value })
              }
            />
          </label>
          <p className="pb-2.5 text-[13px]">
            {stage.dueState === "기한 미지정" ? (
              <span className="text-sage-500">
                기한 미지정 · 날짜를 넣으면 그날 목록 위로 올라옵니다
              </span>
            ) : stage.dueState === "기한 초과" ? (
              <b className="text-red-700">{stage.label}</b>
            ) : stage.dueState === "오늘" ? (
              <b className="text-orange-700">오늘 연락할 날입니다</b>
            ) : (
              <span className="text-sage-500">고객 답변을 기다리는 중</span>
            )}
          </p>
        </div>
        {!quote.rfp && documents.length > 0 && acceptedDocument && (
          <label className="mt-4 block max-w-md">
            <span className="label">고객이 받아들인 견적서</span>
            <select
              aria-label="고객이 받아들인 견적서"
              className="input"
              value={acceptedDocument.version}
              onChange={(event) => setWonVersion(Number(event.target.value))}
            >
              {[...documents].reverse().map((document) => (
                <option key={document.id} value={document.version}>
                  v{document.version} · {document.contractMonths}개월 · 회선당
                  월 {won(document.monthlyPrice)}
                  {document.sentAt ? ` · ${document.sentAt} 발송` : " · 미발송"}
                </option>
              ))}
            </select>
            {amounts.monthlyPrice !== acceptedDocument.monthlyPrice && (
              <span className="mt-1 block text-[13px] font-semibold text-orange-700">
                지금 견적 금액(
                {amounts.monthlyPrice === null
                  ? "미정"
                  : won(amounts.monthlyPrice)}
                )과 다릅니다. 수주하면 고른 견적서의 금액으로 계약을 만듭니다.
              </span>
            )}
          </label>
        )}
        {quote.rfp ? (
          <RfpAwardStep
            quote={quote}
            documentVersion={acceptedDocument?.version}
          />
        ) : (
          <p className="sub-text mt-4">
            고객 답변이 오면 눌러 주세요. 수주하면 회선·계약{" "}
            {quote.circuitCount}건이 함께 만들어집니다.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {!quote.rfp && (
            <button className="btn-primary" onClick={win}>
              수주
            </button>
          )}
          <button
            className="btn-secondary"
            onClick={() => setStatus("실주", "고객 답변: 실주")}
          >
            실주
          </button>
          <button
            className="btn-secondary"
            onClick={() => {
              setHolding(!holding);
              setHoldUntil(addDays(today, 14));
            }}
          >
            보류
          </button>
        </div>
        {holding && (
          <div className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-line bg-sage-50 p-4">
            <label className="min-w-[220px] flex-1">
              <span className="label">보류 사유</span>
              <input
                aria-label="보류 사유"
                className="input"
                placeholder="예: 고객 예산 확정 대기"
                value={holdReason}
                onChange={(event) => setHoldReason(event.target.value)}
              />
            </label>
            <label>
              <span className="label">다시 연락할 날</span>
              <input
                aria-label="다시 연락할 날"
                type="date"
                className="input w-44"
                value={holdUntil}
                onChange={(event) => setHoldUntil(event.target.value)}
              />
            </label>
            <button
              className="btn-primary"
              onClick={() => {
                setStatus("보류", holdReason.trim() || "고객 답변: 보류", {
                  holdReason: holdReason.trim(),
                  nextFollowUpDate: holdUntil,
                });
                setHolding(false);
              }}
            >
              보류로 저장
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/quotes" className="link text-[13px]">
        ← 견적 목록
      </Link>
      {/* 어떤 건인지 한눈에 */}
      <div className="surface-card mt-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="page-title break-words">
              {customer ? (
                <Link
                  to={`/customers/${customer.id}`}
                  className="hover:underline"
                  title="고객사 화면으로"
                >
                  {customer.name}
                </Link>
              ) : (
                "고객사 미지정"
              )}
            </h2>
            <p className="mt-1 text-[15px] font-medium text-sage-700">
              {quote.quoteNumber} ·{" "}
              {quote.rfp
                ? `구간 ${quote.rfp.segments.length}개 · 가격안 ${quote.rfp.options.length}개 · 지금 계산: ${scopeNote}`
                : `${quote.productType} ${quote.specification} · ${quote.circuitCount}회선 · 약정 ${quote.contractMonths}개월`}
            </p>
          </div>
          <Badge
            tone={
              stage.late
                ? "red"
                : won_
                  ? "green"
                  : stage.dueState === "오늘" || stage.followUp
                    ? "orange"
                    : stage.waiting || closed
                      ? "gray"
                      : "blue"
            }
          >
            {stage.label}
          </Badge>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-4 sm:grid-cols-4">
          <div>
            <dt className="sub-text">전체 월 요금 (VAT 별도)</dt>
            <dd className="mt-0.5 font-bold tabular-nums">
              {rfpTotal && rfpTotal.option?.currency !== "KRW"
                ? rfpMoney(rfpTotal.mrc, rfpTotal.option?.currency)
                : amounts.monthlyPrice === null
                  ? "금액 미정"
                  : won(amounts.monthlyPrice * quote.circuitCount)}
            </dd>
          </div>
          <div>
            <dt className="sub-text">약정 {quote.contractMonths}개월 매출</dt>
            <dd className="mt-0.5 font-bold tabular-nums">
              {rfpTotal && rfpTotal.option?.currency !== "KRW"
                ? rfpMoney(rfpTotal.contractValue, rfpTotal.option?.currency)
                : profit.revenue === null
                  ? "금액 미정"
                  : won(profit.revenue)}
            </dd>
          </div>
          <div>
            <dt className="sub-text">공헌이익1 (약정 합계)</dt>
            <dd className="mt-0.5 font-bold tabular-nums">
              {rfpTotal && rfpTotal.option?.currency !== "KRW"
                ? "원화 환산 전"
                : profit.result
                  ? `${(profit.result.contract.contribution1Rate * 100).toFixed(1)}%`
                  : profit.basis}
              {profit.flags
                .filter((flag) => flag.text !== profit.basis)
                .map((flag) => (
                  <span
                    key={flag.text}
                    className={`ml-1.5 rounded px-1.5 py-0.5 text-[11px] ${flag.tone === "red" ? "bg-red-50 text-red-700" : flag.tone === "orange" ? "bg-orange-50 text-orange-700" : "bg-sage-100 text-sage-600"}`}
                  >
                    {flag.text}
                  </span>
                ))}
            </dd>
          </div>
          <div>
            <dt className="sub-text">담당자</dt>
            <dd className="mt-0.5 font-bold">
              {quote.owner ?? "미지정"}
              {user && quote.owner !== user && (
                <button
                  className="link ml-2 text-[13px]"
                  onClick={() => save({ ...quote, owner: user })}
                >
                  내가 맡기
                </button>
              )}
            </dd>
          </div>
        </dl>
      </div>

      {closed && (
        <div className="notice mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <b>{quote.status}</b>(으)로 정리한 견적입니다.
              {quote.status === "보류" && (
                <>
                  {" "}
                  사유: {quote.holdReason || "미입력"} · 다시 연락할 날:{" "}
                  <b
                    className={
                      stage.followUp ? "text-orange-700" : "text-sage-700"
                    }
                  >
                    {quote.nextFollowUpDate || "기한 미지정"}
                    {stage.followUp ? " (연락할 날이 됐습니다)" : ""}
                  </b>
                </>
              )}
            </span>
            <button
              className="link"
              onClick={() =>
                setStatus(
                  sentDocument ||
                    (replied && !infeasible && quote.priceDecidedAt)
                    ? "견적제출"
                    : "기술검토",
                  "다시 진행",
                )
              }
            >
              다시 진행하기
            </button>
          </div>
          {quote.status === "보류" && (
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label>
                <span className="label">다시 연락할 날 바꾸기</span>
                <input
                  aria-label="다시 연락할 날 바꾸기"
                  type="date"
                  className="input w-44"
                  value={quote.nextFollowUpDate}
                  onChange={(event) =>
                    save({ ...quote, nextFollowUpDate: event.target.value })
                  }
                />
              </label>
              <label className="min-w-[200px] flex-1">
                <span className="label">연락 결과·사유</span>
                <input
                  aria-label="연락 결과·사유"
                  className="input"
                  defaultValue={quote.holdReason ?? ""}
                  onBlur={(event) =>
                    event.target.value !== (quote.holdReason ?? "") &&
                    save({
                      ...quote,
                      holdReason: event.target.value,
                      lastContactDate: today,
                    })
                  }
                />
              </label>
              <button
                className="btn-secondary"
                onClick={() => setStatus("실주", "보류 뒤 실주")}
              >
                실주로 정리
              </button>
            </div>
          )}
        </div>
      )}

      {quote.rfp && <RfpPanel quote={quote} />}

      <ol className="mt-3 space-y-2">
        {STAGE_LABELS.map((label, index) => {
          const open = shown === index;
          const isCurrent = current === index;
          const isDone = done(index);
          return (
            <li
              key={label}
              className={`surface-card ${isCurrent ? "border-teal-500" : ""}`}
            >
              <button
                aria-expanded={open}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left sm:px-5"
                onClick={() =>
                  setPicked({ step: open ? -1 : index, at: current })
                }
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isDone ? "bg-teal-600 text-white" : isCurrent ? "border-2 border-teal-600 text-teal-700" : "bg-sage-100 text-sage-500"}`}
                >
                  {isDone ? "✓" : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`section-title ${!isDone && !isCurrent ? "text-sage-400" : ""}`}
                  >
                    {label}
                  </span>
                  {isCurrent && (
                    <span className="ml-2 rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-800">
                      지금 할 일
                    </span>
                  )}
                  {!open && summaries[index] && (
                    <span className="sub-text mt-0.5 block break-words">
                      {summaries[index]}
                    </span>
                  )}
                </span>
                <span aria-hidden className="text-sage-400">
                  {open ? "⌃" : "⌄"}
                </span>
              </button>
              {open && (
                <div className="border-t border-line px-4 py-4 sm:px-5">
                  {body(index)}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* 되돌릴 수 없는 동작은 업무 단계와 떨어뜨려 맨 아래에 둔다 */}
      <div className="mt-8 flex items-center justify-between border-t border-line pt-4">
        <p className="sub-text">
          이 견적을 더 쓰지 않으면 지울 수 있습니다. 견적서 이력도 함께
          지워집니다.
        </p>
        <button className="btn-danger" onClick={() => setConfirm(true)}>
          견적 삭제
        </button>
      </div>
      <ConfirmDialog
        open={confirm}
        title="견적을 삭제할까요?"
        message="삭제한 견적과 견적서 이력은 되돌릴 수 없습니다."
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          dispatch({ type: "deleteQuote", id: quote.id });
          navigate("/quotes");
        }}
      />
    </div>
  );
}
