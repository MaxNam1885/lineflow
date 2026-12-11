import {
  documentMoney,
  installFeeText,
  type DocumentTerms,
} from "../lib/quoteDocument";
import { won } from "./MoneyInput";
import { currentSelection, money, selectionTotal } from "../lib/rfp";
import type { Rfp } from "../types";

/**
 * 고객에게 보여 주는 견적서 한 장. 미리보기와 PDF(인쇄)가 이 한 컴포넌트를 같이 쓴다.
 * 받은 조건만 그리고, 내부 원가·투자비·수익성 값은 받지도 않는다.
 */
export function QuoteDocumentView({
  terms,
  versionLabel,
  issuedAt,
}: {
  terms: DocumentTerms;
  /** 예: "v1", 확정 전이면 "초안" */
  versionLabel: string;
  /** 확정 전이면 빈 문자열 */
  issuedAt: string;
}) {
  const priced = terms.monthlyPrice !== null;
  const money = priced
    ? documentMoney({ ...terms, monthlyPrice: terms.monthlyPrice ?? 0 })
    : null;
  const percent = Math.round(terms.vatRate * 100);
  // 설치비는 견적 전체에 한 번. 월 요금이 미정이어도 따로 보여 준다.
  const installFee = terms.installFee ?? null;
  const installVat = Math.round((installFee ?? 0) * terms.vatRate);
  const info: Array<[string, string]> = [
    ["상품", terms.productType],
    ["규격", terms.specification],
    ["회선 수", `${terms.circuitCount}회선`],
    ["약정기간", `${terms.contractMonths}개월`],
    [
      "설치 구간",
      `${terms.parentAddress || "미입력"}  ↔  ${terms.childAddress || "미입력"}`,
    ],
    ["제공 조건", terms.conditions || "별도 조건 없음"],
  ];
  return (
    <article
      aria-label="고객 견적서"
      className="print-sheet mx-auto max-w-[760px] rounded-lg border border-line bg-white p-8 text-[13px] leading-6 text-ink sm:p-10"
    >
      {/* 인쇄할 때 앱 머리줄(header)만 숨기므로 여기는 div 로 둔다 */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy pb-4">
        <h1 className="text-2xl font-bold tracking-[0.3em]">견적서</h1>
        <dl className="grid grid-cols-[auto_auto] gap-x-4 text-right text-xs">
          <dt className="text-slate-500">견적번호</dt>
          <dd className="font-semibold">{terms.quoteNumber}</dd>
          <dt className="text-slate-500">버전</dt>
          <dd className="font-semibold">{versionLabel}</dd>
          <dt className="text-slate-500">발행일</dt>
          <dd className="font-semibold">{issuedAt || "확정 전"}</dd>
          <dt className="text-slate-500">유효기한</dt>
          <dd className="font-semibold">{terms.validUntil}</dd>
        </dl>
      </div>
      <p className="mt-5 text-base">
        <b>{terms.customerName || "고객사 미입력"}</b> 귀중
      </p>
      <p className="mt-1 text-slate-600">아래와 같이 견적드립니다.</p>
      {terms.rfp ? (
        <RfpDocumentBody rfp={terms.rfp} terms={terms} percent={percent} />
      ) : (
        <SingleBody />
      )}
    </article>
  );

  function SingleBody() {
    return (
      <>
        <h2 className="mt-6 text-sm font-bold">1. 제공 내역</h2>
        <table className="mt-2 w-full border-collapse">
          <tbody>
            {info.map(([label, value]) => (
              <tr key={label} className="border-y border-line">
                <th className="w-28 bg-chrome px-3 py-2 text-left font-semibold">
                  {label}
                </th>
                <td className="whitespace-pre-wrap px-3 py-2">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-6 text-sm font-bold">2. 요금</h2>
        <table className="mt-2 w-full border-collapse tabular-nums">
          <thead>
            <tr className="border-y border-line bg-chrome text-left">
              <th className="px-3 py-2 font-semibold">구분</th>
              <th className="px-3 py-2 text-right font-semibold">
                공급가액 (VAT 별도)
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                부가세 {percent}%
              </th>
              <th className="px-3 py-2 text-right font-semibold">
                합계 (VAT 포함)
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <td className="px-3 py-2">
                회선당 월 요금
                <span className="block text-[11px] text-slate-500">
                  회선 1개 · 매월
                </span>
              </td>
              <td className="px-3 py-2 text-right">
                {money ? won(money.monthlyPerCircuit) : "미정"}
              </td>
              <td className="px-3 py-2 text-right text-slate-400">-</td>
              <td className="px-3 py-2 text-right text-slate-400">-</td>
            </tr>
            <tr className="border-b border-line font-semibold">
              <td className="px-3 py-2">
                전체 월 요금
                <span className="block text-[11px] font-normal text-slate-500">
                  {terms.circuitCount}회선 합계 · 매월
                </span>
              </td>
              <td className="px-3 py-2 text-right">
                {money ? won(money.monthlyTotal) : "미정"}
              </td>
              <td className="px-3 py-2 text-right">
                {money ? won(money.monthlyVat) : "-"}
              </td>
              <td className="px-3 py-2 text-right">
                {money ? won(money.monthlyWithVat) : "-"}
              </td>
            </tr>
            <tr className="border-b border-line">
              <td className="px-3 py-2">
                일회성 설치비
                <span className="block text-[11px] text-slate-500">
                  견적 전체 · 개통 시 1회
                </span>
              </td>
              {installFee !== null && installFee > 0 ? (
                <>
                  <td className="px-3 py-2 text-right">{won(installFee)}</td>
                  <td className="px-3 py-2 text-right">{won(installVat)}</td>
                  <td className="px-3 py-2 text-right">
                    {won(installFee + installVat)}
                  </td>
                </>
              ) : (
                <td className="px-3 py-2 text-right" colSpan={3}>
                  {installFeeText(installFee)}
                </td>
              )}
            </tr>
          </tbody>
        </table>
        <ul className="mt-4 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
          <li>
            모든 금액은 부가가치세(VAT) 별도 공급가액 기준입니다. 부가세{" "}
            {percent}
            %는 월 요금과 일회성 설치비에 각각 따로 청구됩니다.
          </li>
          <li>
            월 요금은 약정기간 {terms.contractMonths}개월 동안 매월 청구되고,
            일회성 설치비는 회선 수와 관계없이 견적 전체에 대해 개통 시 한 번
            청구됩니다.
          </li>
          <li>본 견적은 유효기한 {terms.validUntil}까지 유효합니다.</li>
        </ul>
      </>
    );
  }
}

/** 여러 구간 요청의 견적서 본문: 제시한 구간, 가격안, 기술 답변과 예외, 첨부 목록 */
function RfpDocumentBody({
  rfp,
  terms,
  percent,
}: {
  rfp: Rfp;
  terms: DocumentTerms;
  percent: number;
}) {
  const total = selectionTotal(rfp, currentSelection(rfp));
  const currency = total.option?.currency ?? "KRW";
  const answered = rfp.requirements.filter(
    (requirement) => requirement.answer !== "미답변",
  );
  const th = "bg-chrome px-3 py-2 text-left font-semibold";
  const td = "px-3 py-2 align-top";
  return (
    <>
      <h2 className="mt-6 text-sm font-bold">1. 제공 구간</h2>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-y border-line">
            <th className={th}>구간</th>
            <th className={th}>상품</th>
            <th className={th}>양 끝단</th>
            <th className={th}>수량</th>
          </tr>
        </thead>
        <tbody>
          {total.lines.map(({ segment }) => (
            <tr key={segment.id} className="border-b border-line">
              <td className={td}>{segment.name}</td>
              <td className={td}>{segment.service}</td>
              <td className={td}>
                {segment.aEnd}
                {segment.zEnd ? ` ↔ ${segment.zEnd}` : ""}
              </td>
              <td className={`${td} whitespace-nowrap`}>
                {segment.quantity} {segment.unit}
                {segment.bandwidth ? ` · ${segment.bandwidth}` : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rfp.commonTerms && (
        <p className="mt-2 text-xs text-slate-600">
          공통 조건: {rfp.commonTerms}
        </p>
      )}

      <h2 className="mt-6 text-sm font-bold">
        2. 요금 · {total.option?.name ?? ""}
        {total.option?.termNote ? ` (${total.option.termNote})` : ""} ·{" "}
        {currency}
      </h2>
      <table className="mt-2 w-full border-collapse tabular-nums">
        <thead>
          <tr className="border-y border-line">
            <th className={th}>구간</th>
            <th className={th}>과금 기준</th>
            <th className={`${th} text-right`}>월 요금 (MRC)</th>
            <th className={`${th} text-right`}>일회성 (NRC)</th>
          </tr>
        </thead>
        <tbody>
          {total.lines.map(({ segment, price, mrc, nrc }) => (
            <tr key={segment.id} className="border-b border-line">
              <td className={td}>{segment.name}</td>
              <td className={td}>
                {price?.basis ?? "-"} × {segment.quantity} {segment.unit}
                {(price?.charges ?? []).map((charge) => (
                  <span key={charge.name} className="block text-[11px]">
                    {charge.name}: {charge.included ? "요금에 포함" : "별도"}
                  </span>
                ))}
              </td>
              <td className={`${td} text-right`}>
                {total.option?.contractType === "IRU"
                  ? `사용권 ${money(price?.iruFee, currency)}`
                  : money(mrc, currency)}
              </td>
              <td className={`${td} text-right`}>
                {total.option?.contractType === "IRU"
                  ? `유지관리 연 ${money(price?.omFeeYearly, currency)}`
                  : money(nrc, currency)}
              </td>
            </tr>
          ))}
          {total.option?.contractType !== "IRU" && (
            <tr className="border-b border-line font-semibold">
              <td className={td} colSpan={2}>
                합계 ({total.lines.length}구간 · 공급가액)
              </td>
              <td className={`${td} text-right`}>
                {money(total.mrc, currency)}
              </td>
              <td className={`${td} text-right`}>
                {money(total.nrc, currency)}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {answered.length > 0 && (
        <>
          <h2 className="mt-6 text-sm font-bold">3. 기술·계약 조건 답변</h2>
          <table className="mt-2 w-full border-collapse">
            <thead>
              <tr className="border-y border-line">
                <th className={th}>항목</th>
                <th className={th}>요청</th>
                <th className={th}>답변</th>
              </tr>
            </thead>
            <tbody>
              {answered.map((requirement) => (
                <tr key={requirement.id} className="border-b border-line">
                  <td className={td}>{requirement.topic}</td>
                  <td className={td}>
                    {requirement.sourceText}
                    {requirement.requestedValue
                      ? ` (${requirement.requestedValue})`
                      : ""}
                  </td>
                  <td className={td}>
                    <b>{requirement.answer}</b>
                    {requirement.offeredValue
                      ? ` · 제안 ${requirement.offeredValue}`
                      : ""}
                    {requirement.reason && (
                      <span className="block text-[11px]">
                        사유: {requirement.reason}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {rfp.deliverables.length > 0 && (
        <>
          <h2 className="mt-6 text-sm font-bold">첨부·제출 자료</h2>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {rfp.deliverables.map((deliverable) => (
              <li key={deliverable.id}>
                {deliverable.name}: {deliverable.status}
                {deliverable.fileName ? ` (${deliverable.fileName})` : ""}
              </li>
            ))}
          </ul>
        </>
      )}
      <ul className="mt-4 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
        <li>
          금액은 {currency} 공급가액 기준이며 부가가치세 {percent}%는
          별도입니다.
        </li>
        <li>본 견적은 유효기한 {terms.validUntil}까지 유효합니다.</li>
      </ul>
    </>
  );
}
