import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES, type Quote, type Rfp } from "../types";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { quoteStage, type QuoteStage } from "../lib/quoteStage";
import { loadProfitRates } from "../lib/profitRates";
import { quoteProfitView } from "../lib/quoteProfit";
import { amountOf } from "../lib/quoteCosts";
import { circuitSlots } from "../lib/workflows";
import {
  currentSelection,
  expectedContractCount,
  money,
  selectionTotal,
} from "../lib/rfp";

/** 빠르게 고르는 분류. 실제 견적 상태에서 계산한다. */
const FILTERS = [
  { key: "mine", label: "내 담당" },
  { key: "overdue", label: "기한 초과" },
  { key: "tech", label: "기술팀 회신 대기" },
  { key: "customer", label: "고객 답변 대기" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

/** 급한 순서: 기한 초과 → 오늘 → 내가 할 일 → 기다리는 중 → 끝난 것 */
/** 여러 구간 요청의 목록 표기: [상품과 구간 수, 지금 계산하는 구성]. 금액은 이 구성 하나의 합이다. */
const rfpLine = (quote: Quote): [string, string] => {
  const rfp = quote.rfp as Rfp;
  const total = selectionTotal(rfp, currentSelection(rfp));
  return [
    `${rfp.segments[0]?.service ?? "요청"} · 구간 ${rfp.segments.length}개`,
    `${total.lines.map((line) => line.segment.name).join(" + ") || "구간 없음"} · ${total.option?.name ?? "가격안 없음"}`,
  ];
};

/** 원화가 아닌 가격안이면 그 통화의 월 합계를 보여 준다. 원화로 바꿔 더하지 않는다. */
const foreign = (quote: Quote) => {
  if (!quote.rfp) return "";
  const total = selectionTotal(quote.rfp, currentSelection(quote.rfp));
  const currency = total.option?.currency ?? "KRW";
  return currency === "KRW" || total.mrc === null
    ? ""
    : money(total.mrc, currency);
};

const order = (stage: QuoteStage, unlinked: boolean) =>
  stage.late
    ? 0
    : stage.dueState === "오늘" || stage.followUp || unlinked
      ? 1
      : stage.current === -1 || stage.current === 6
        ? 4
        : stage.waiting
          ? 3
          : 2;

export function QuotesPage() {
  const { data, today, user, syncStatus } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [active, setActive] = useState<FilterKey[]>([]);
  const rates = useMemo(() => loadProfitRates(window.localStorage), []);

  const all = useMemo(
    () =>
      data.quotes.map((quote) => {
        const request = (data.techRequests ?? []).find(
          (item) => item.quoteId === quote.id,
        );
        const stage = quoteStage(quote, request, today);
        // 수주했는데 회선이 다 연결되지 않은 건
        const unlinked =
          quote.status === "수주" &&
          (quote.rfp
            ? data.circuits.filter((c) => c.linkedQuoteId === quote.id).length <
              expectedContractCount(quote)
            : circuitSlots(quote, data.circuits).some((slot) => !slot.circuit));
        return {
          quote,
          request,
          stage,
          unlinked,
          customer: data.customers.find((c) => c.id === quote.customerId),
        };
      }),
    [data, today],
  );
  const matches = (row: (typeof all)[number], key: FilterKey) =>
    key === "mine"
      ? Boolean(user) && row.quote.owner === user
      : key === "overdue"
        ? row.stage.late
        : key === "tech"
          ? row.stage.current === 2
          : row.stage.current === 5;
  // 끝난 견적 가운데서도 챙길 일이 남은 건(다시 연락할 보류, 회선 미연결)은 늘 보여 준다.
  const needsCare = (row: (typeof all)[number]) =>
    IN_PROGRESS_STATUSES.includes(row.quote.status) ||
    row.stage.followUp ||
    row.unlinked;
  const keyword = search.trim().toLowerCase();
  const rows = all
    .filter(
      (row) =>
        (showDone || needsCare(row)) &&
        active.every((key) => matches(row, key)) &&
        (!keyword ||
          (row.customer?.name ?? "").toLowerCase().includes(keyword) ||
          row.quote.quoteNumber.toLowerCase().includes(keyword)),
    )
    .sort(
      (a, b) =>
        order(a.stage, a.unlinked) - order(b.stage, b.unlinked) ||
        (a.stage.dueDate || "9999").localeCompare(b.stage.dueDate || "9999") ||
        b.quote.updatedAt.localeCompare(a.quote.updatedAt),
    );
  const count = (key: FilterKey) =>
    all.filter((row) => needsCare(row) && matches(row, key)).length;
  const doneCount = all.filter((row) => !needsCare(row)).length;
  const filtering = Boolean(keyword) || active.length > 0 || showDone;
  const reset = () => {
    setSearch("");
    setActive([]);
    setShowDone(false);
  };
  const urgent = all.filter(
    (row) => needsCare(row) && order(row.stage, row.unlinked) <= 1,
  ).length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="page-title">견적</h2>
          <p className="sub-text mt-0.5">
            {urgent
              ? `오늘 챙길 건 ${urgent}건이 위에 있습니다.`
              : "오늘 급한 건이 없습니다."}
          </p>
        </div>
        <button className="btn-primary" onClick={() => navigate("/quotes/new")}>
          + 견적 요청 등록
        </button>
      </div>

      <div className="mt-5">
        <label className="relative block">
          <span className="sr-only">견적 검색</span>
          <span
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-sage-400"
          >
            ⌕
          </span>
          <input
            type="search"
            aria-label="견적 검색"
            className="input h-12 border-2 border-teal-600 pl-11 text-[15px] focus:ring-4"
            placeholder="고객사 또는 견적번호 검색"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div
          role="group"
          aria-label="견적 분류"
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          {FILTERS.map((filter) => {
            const on = active.includes(filter.key);
            return (
              <button
                key={filter.key}
                className="chip"
                aria-pressed={on}
                onClick={() =>
                  setActive(
                    on
                      ? active.filter((key) => key !== filter.key)
                      : [...active, filter.key],
                  )
                }
              >
                {filter.label}
                <span className="tabular-nums opacity-70">
                  {count(filter.key)}
                </span>
              </button>
            );
          })}
          <button
            className="chip"
            aria-pressed={showDone}
            title="수주·실주·보류로 끝난 견적을 함께 보여 줍니다"
            onClick={() => setShowDone(!showDone)}
          >
            수주·실주·보류 포함
            <span className="tabular-nums opacity-70">{doneCount}</span>
          </button>
          {filtering && (
            <button className="link ml-1 text-[13px]" onClick={reset}>
              검색·분류 지우기
            </button>
          )}
        </div>
      </div>

      <div className="surface-card mt-4 overflow-hidden">
        {syncStatus === "확인 중" && (
          <div role="status" className="border-b border-line px-4 py-2">
            <p className="sub-text mb-1.5">
              서버에서 견적을 불러오는 중입니다.
            </p>
            <div className="progress-indeterminate" />
          </div>
        )}
        {syncStatus === "이 브라우저에만 저장됨" && (
          <p
            role="alert"
            className="border-b border-orange-200 bg-orange-50 px-4 py-2 text-[13px] font-semibold text-orange-800"
          >
            서버에 저장하지 못했습니다. 지금 내용은 이 브라우저에만 있습니다.
            연결이 돌아오면 다음 변경 때 다시 저장합니다.
          </p>
        )}
        {rows.length ? (
          <table className="data-table stack-table">
            <thead>
              <tr>
                <th>고객사</th>
                <th className="hidden md:table-cell">회선</th>
                <th className="text-right">전체 월 요금</th>
                <th className="text-right">공헌이익1 (약정 합계)</th>
                <th>지금 할 일</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const { quote, stage } = row;
                // 견적 상세와 같은 함수로 계산한다.
                const profit = quoteProfitView(
                  quote,
                  row.request,
                  rates,
                  data.targetMargin,
                );
                const price = amountOf(quote, "monthlyPrice");
                return (
                  <tr
                    key={quote.id}
                    data-interactive="true"
                    onClick={() => navigate(`/quotes/${quote.id}`)}
                  >
                    <td className="max-w-[260px]">
                      <Link
                        to={`/quotes/${quote.id}`}
                        onClick={(event) => event.stopPropagation()}
                        className="block break-words text-[15px] font-bold text-ink hover:text-teal-700 hover:underline"
                      >
                        {row.customer?.name ?? "고객사 미지정"}
                      </Link>
                      <span className="mt-0.5 block text-[13px] text-sage-500">
                        {quote.quoteNumber}
                        {quote.owner ? ` · ${quote.owner}` : " · 담당 미지정"}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-sage-500 md:hidden">
                        {quote.rfp
                          ? rfpLine(quote).join(" · ")
                          : `${quote.productType} ${quote.specification} · ${quote.circuitCount}회선 · ${quote.contractMonths}개월`}
                      </span>
                    </td>
                    <td className="hidden md:table-cell">
                      <span className="block font-medium">
                        {quote.rfp
                          ? rfpLine(quote)[0]
                          : `${quote.productType} ${quote.specification}`}
                      </span>
                      <span className="block text-[13px] text-sage-500">
                        {quote.rfp
                          ? rfpLine(quote)[1]
                          : `${quote.circuitCount}회선 · 약정 ${quote.contractMonths}개월`}
                      </span>
                    </td>
                    <td className="stack-amount whitespace-nowrap text-right tabular-nums">
                      {foreign(quote) ? (
                        <span className="font-semibold">{foreign(quote)}</span>
                      ) : price !== null ? (
                        <span className="font-semibold">
                          {won(price * quote.circuitCount)}
                        </span>
                      ) : (
                        <span className="text-sage-500">금액 미정</span>
                      )}
                    </td>
                    <td className="stack-profit text-right">
                      {profit.result && (
                        <span
                          className={`block font-semibold tabular-nums ${profit.result.contract.contribution1 < 0 ? "text-red-700" : ""}`}
                        >
                          {(
                            profit.result.contract.contribution1Rate * 100
                          ).toFixed(1)}
                          %
                        </span>
                      )}
                      <span className="flex flex-wrap justify-end gap-1">
                        {profit.flags.map((flag) => (
                          <span
                            key={flag.text}
                            className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${flag.tone === "red" ? "bg-red-50 text-red-700" : flag.tone === "orange" ? "bg-orange-50 text-orange-700" : "bg-sage-100 text-sage-600"}`}
                          >
                            {flag.text}
                          </span>
                        ))}
                        {profit.result &&
                          profit.basis === "기술팀 회신 반영" && (
                            <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-bold text-teal-800">
                              비용 확정
                            </span>
                          )}
                      </span>
                    </td>
                    <td className="stack-status">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {/* 바로 확인해야 하는 것만 강한 색으로 */}
                        <Badge
                          tone={
                            stage.late
                              ? "red"
                              : stage.dueState === "오늘" || stage.followUp
                                ? "orange"
                                : stage.current === 6
                                  ? "green"
                                  : stage.waiting || stage.current === -1
                                    ? "gray"
                                    : "blue"
                          }
                        >
                          {stage.label}
                        </Badge>
                        {row.unlinked && <Badge tone="red">회선 미연결</Badge>}
                      </span>
                      {stage.dueState && (
                        <span className="mt-1 block whitespace-nowrap text-[13px] text-sage-500">
                          {stage.dueState === "기한 미지정"
                            ? "기한 미지정"
                            : `${stage.current === 2 ? "회신기한" : "다음 연락일"} ${stage.dueDate}`}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="px-6 py-14 text-center">
            {data.quotes.length === 0 ? (
              <>
                <p className="section-title">아직 견적이 없습니다</p>
                <p className="sub-text mt-1">
                  고객 요청을 등록하면 여기에서 다음 할 일을 챙길 수 있습니다.
                </p>
                <button
                  className="btn-primary mt-4"
                  onClick={() => navigate("/quotes/new")}
                >
                  + 견적 요청 등록
                </button>
              </>
            ) : filtering ? (
              <>
                <p className="section-title">조건에 맞는 견적이 없습니다</p>
                <p className="sub-text mt-1">
                  검색어나 분류를 지우면 다시 볼 수 있습니다.
                </p>
                <button className="btn-secondary mt-4" onClick={reset}>
                  검색·분류 지우기
                </button>
              </>
            ) : (
              <>
                <p className="section-title">진행 중인 견적이 없습니다</p>
                <button
                  className="btn-secondary mt-4"
                  onClick={() => setShowDone(true)}
                >
                  끝난 견적 {doneCount}건 보기
                </button>
              </>
            )}
          </div>
        )}
      </div>
      <p className="sub-text mt-2">
        공헌이익1은 약정기간 합계 기준이며, 목표 이익률 {data.targetMargin}%와
        비교합니다. 줄을 누르거나 고객사 이름에서 Enter를 누르면 견적이
        열립니다.
      </p>
    </div>
  );
}
