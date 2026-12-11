import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { Badge } from "./Badge";
import { OptionalMoneyInput } from "./MoneyInput";
import {
  answerRequirement,
  applyAmendment,
  awardContracts,
  compareOptions,
  currentSelection,
  leadTimeText,
  money,
  priceOf,
  recordAward,
  selectionProblems,
  selectionTotal,
  setDeliverable,
  setSegmentStatus,
  syncQuoteFromRfp,
  withBundles,
} from "../lib/rfp";
import { changeQuoteStatus } from "../lib/quoteManagement";
import type {
  Quote,
  Rfp,
  RfpAnswerStatus,
  RfpDeliverableStatus,
  RfpOption,
  RfpPrice,
  RfpRequirementLevel,
  RfpSegment,
  RfpSegmentRole,
  RfpSegmentStatus,
  RfpUnit,
} from "../types";

const SEGMENT_STATUSES: RfpSegmentStatus[] = [
  "접수",
  "기술 검토",
  "견적 제출",
  "보류",
  "수주",
  "NO BID",
];
const ROLES: RfpSegmentRole[] = ["필수", "대안", "추가 옵션", "장래 확장"];
const UNITS: RfpUnit[] = ["회선", "FP", "포트"];
const LEVELS: RfpRequirementLevel[] = ["필수", "선호", "질의", "제외"];
const ANSWERS: RfpAnswerStatus[] = [
  "미답변",
  "동의",
  "부분 동의",
  "불가",
  "고객 확인 필요",
];
const DELIVERABLE_STATUSES: RfpDeliverableStatus[] = [
  "요청됨",
  "준비 중",
  "첨부 완료",
  "인계 시 제출",
];
const FIELD_NAMES = {
  aEnd: "A-end",
  zEnd: "Z-end",
  bandwidth: "대역폭",
  quantity: "수량",
  desiredRfs: "희망 RFS",
} as const;
const newId = () => crypto.randomUUID().slice(0, 8);

const roleText = (segment: RfpSegment) =>
  segment.bundle
    ? `필수 · ${segment.bundle} (함께 제공)`
    : segment.choiceGroup
      ? "대안 (하나만 선택)"
      : segment.role;

/**
 * 여러 구간·가격 대안이 있는 요청. 구간, 가격안, 기술·계약 조건, 제출물, 질문을 한곳에서 본다.
 * 바꿀 때마다 견적의 요약 값(지금 계산하는 구성의 합계)을 함께 맞춘다.
 */
export function RfpPanel({ quote }: { quote: Quote }) {
  const { dispatch, today, user } = useApp();
  const rfp = quote.rfp as Rfp;
  const [adding, setAdding] = useState<"" | "segment" | "option" | "need">("");
  const [error, setError] = useState("");
  const [segmentDraft, setSegmentDraft] = useState({
    name: "",
    service: "전용회선",
    aEnd: "",
    zEnd: "",
    quantity: "1",
    unit: "회선" as RfpUnit,
    bandwidth: "",
    role: "필수" as RfpSegmentRole,
    group: "",
  });
  const [optionDraft, setOptionDraft] = useState({
    name: "",
    months: "36",
    currency: "KRW",
    kind: "요청 비교안" as RfpOption["kind"],
  });
  const [needDraft, setNeedDraft] = useState({
    topic: "",
    sourceText: "",
    level: "필수" as RfpRequirementLevel,
    requestedValue: "",
    segmentId: "",
  });

  const save = (next: Rfp) => {
    setError("");
    dispatch({
      type: "upsertQuote",
      quote: syncQuoteFromRfp({ ...quote, rfp: next, updatedAt: today }),
    });
  };
  const attempt = (run: () => Rfp) => {
    try {
      save(run());
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "저장하지 못했습니다.",
      );
    }
  };
  const selection = currentSelection(rfp);
  const selectedIds = withBundles(rfp, selection.segmentIds);
  const total = selectionTotal(rfp, selection);
  const compared = compareOptions(rfp, selection.segmentIds);
  const problems = selectionProblems(rfp, selection);
  const locked = Boolean(rfp.award);
  const segmentName = (id: string) =>
    rfp.segments.find((segment) => segment.id === id)?.name ?? id;

  const toggleSegment = (segment: RfpSegment) => {
    let ids = selection.segmentIds.includes(segment.id)
      ? selection.segmentIds.filter((id) => id !== segment.id)
      : [...selection.segmentIds, segment.id];
    // 함께 제공하는 구간은 같이 빠진다.
    if (!ids.includes(segment.id) && segment.bundle)
      ids = ids.filter(
        (id) =>
          rfp.segments.find((item) => item.id === id)?.bundle !==
          segment.bundle,
      );
    // 하나만 고르는 대안은 새로 고른 것으로 바꾼다.
    if (ids.includes(segment.id) && segment.choiceGroup)
      ids = ids.filter(
        (id) =>
          id === segment.id ||
          rfp.segments.find((item) => item.id === id)?.choiceGroup !==
            segment.choiceGroup,
      );
    save({ ...rfp, selection: { ...selection, segmentIds: ids } });
  };
  const setPrice = (
    segmentId: string,
    optionId: string,
    patch: Partial<RfpPrice>,
  ) => {
    const existing = priceOf(rfp, segmentId, optionId);
    const base: RfpPrice = existing ?? {
      segmentId,
      optionId,
      basis: `per ${rfp.segments.find((s) => s.id === segmentId)?.unit ?? "회선"}`,
      perUnit: true,
      mrc: null,
      nrc: null,
      tax: "별도",
    };
    save({
      ...rfp,
      prices: [
        ...rfp.prices.filter(
          (price) =>
            !(price.segmentId === segmentId && price.optionId === optionId),
        ),
        { ...base, ...patch },
      ],
    });
  };

  return (
    <section className="surface-card mt-4 p-5" aria-label="여러 구간 요청">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="section-title">
            요청 구성 · 구간 {rfp.segments.length}개 · 가격안{" "}
            {rfp.options.length}개
          </h3>
          <p className="sub-text mt-0.5">
            고객 요청번호 {rfp.customerRef || "미입력"} · 접수 {rfp.receivedAt}{" "}
            · 회신기한 {rfp.dueDate || "미정"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["segment", "+ 구간 추가"],
              ["option", "+ 비교안 추가"],
              ["need", "+ 기술 조건 추가"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              className="btn-secondary"
              aria-pressed={adding === key}
              onClick={() => setAdding(adding === key ? "" : key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <label className="mt-3 block">
        <span className="label">공통 조건 (모든 구간에 적용)</span>
        <textarea
          aria-label="공통 조건"
          className="input h-auto py-2"
          rows={2}
          defaultValue={rfp.commonTerms}
          onBlur={(event) =>
            event.target.value !== rfp.commonTerms &&
            save({ ...rfp, commonTerms: event.target.value })
          }
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-semibold text-red-700">
          {error}
        </p>
      )}

      {adding === "segment" && (
        <div className="mt-3 grid gap-2 rounded-lg border border-line bg-chrome p-3 sm:grid-cols-4">
          {(
            [
              ["name", "구간 이름 (고객 표기)"],
              ["service", "상품"],
              ["aEnd", "A-end"],
              ["zEnd", "Z-end (없으면 비움)"],
              ["quantity", "수량"],
              ["bandwidth", "대역폭 (없으면 비움)"],
              ["group", "묶음 이름 (함께 제공·대안)"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              <span className="label">{label}</span>
              <input
                aria-label={`새 구간 ${label}`}
                className="input"
                value={segmentDraft[key]}
                onChange={(event) =>
                  setSegmentDraft({
                    ...segmentDraft,
                    [key]: event.target.value,
                  })
                }
              />
            </label>
          ))}
          <label>
            <span className="label">단위</span>
            <select
              aria-label="새 구간 단위"
              className="input"
              value={segmentDraft.unit}
              onChange={(event) =>
                setSegmentDraft({
                  ...segmentDraft,
                  unit: event.target.value as RfpUnit,
                })
              }
            >
              {UNITS.map((unit) => (
                <option key={unit}>{unit}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">구분</span>
            <select
              aria-label="새 구간 구분"
              className="input"
              value={segmentDraft.role}
              onChange={(event) =>
                setSegmentDraft({
                  ...segmentDraft,
                  role: event.target.value as RfpSegmentRole,
                })
              }
            >
              {ROLES.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button
              className="btn-primary"
              disabled={!segmentDraft.name.trim() || !segmentDraft.aEnd.trim()}
              onClick={() => {
                const group = segmentDraft.group.trim() || undefined;
                save({
                  ...rfp,
                  segments: [
                    ...rfp.segments,
                    {
                      id: newId(),
                      name: segmentDraft.name.trim(),
                      service: segmentDraft.service.trim(),
                      aEnd: segmentDraft.aEnd.trim(),
                      zEnd: segmentDraft.zEnd.trim(),
                      quantity: Math.max(1, Number(segmentDraft.quantity) || 1),
                      unit: segmentDraft.unit,
                      bandwidth: segmentDraft.bandwidth.trim(),
                      role: segmentDraft.role,
                      bundle: segmentDraft.role === "필수" ? group : undefined,
                      choiceGroup:
                        segmentDraft.role === "대안" ? group : undefined,
                      status: "접수",
                    },
                  ],
                  selection: undefined,
                });
                setSegmentDraft({ ...segmentDraft, name: "", zEnd: "" });
                setAdding("");
              }}
            >
              구간 저장
            </button>
          </div>
        </div>
      )}
      {adding === "option" && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-line bg-chrome p-3">
          <label>
            <span className="label">약정 개월 (IRU 는 비움)</span>
            <input
              aria-label="새 비교안 약정 개월"
              className="input w-36"
              inputMode="numeric"
              value={optionDraft.months}
              onChange={(event) =>
                setOptionDraft({ ...optionDraft, months: event.target.value })
              }
            />
          </label>
          <label>
            <span className="label">이름</span>
            <input
              aria-label="새 비교안 이름"
              className="input w-40"
              placeholder="예: 60개월, IRU"
              value={optionDraft.name}
              onChange={(event) =>
                setOptionDraft({ ...optionDraft, name: event.target.value })
              }
            />
          </label>
          <label>
            <span className="label">통화</span>
            <input
              aria-label="새 비교안 통화"
              className="input w-24"
              value={optionDraft.currency}
              onChange={(event) =>
                setOptionDraft({
                  ...optionDraft,
                  currency: event.target.value.toUpperCase(),
                })
              }
            />
          </label>
          <button
            className="btn-primary"
            onClick={() => {
              const months = Number(optionDraft.months) || null;
              save({
                ...rfp,
                options: [
                  ...rfp.options,
                  {
                    id: newId(),
                    name:
                      optionDraft.name.trim() ||
                      (months ? `${months}개월` : "IRU"),
                    kind: rfp.options.length ? "요청 비교안" : "기본",
                    contractType: months ? "임대" : "IRU",
                    contractMonths: months,
                    currency: optionDraft.currency || "KRW",
                  },
                ],
              });
              setAdding("");
            }}
          >
            비교안 저장
          </button>
          <p className="sub-text w-full">
            비교안을 더해도 금액은 가격안끼리 더하지 않습니다. 고객이 요청한
            조합만 넣어 주세요.
          </p>
        </div>
      )}
      {adding === "need" && (
        <div className="mt-3 grid gap-2 rounded-lg border border-line bg-chrome p-3 sm:grid-cols-4">
          <label>
            <span className="label">항목</span>
            <input
              aria-label="새 조건 항목"
              className="input"
              placeholder="예: MTU, 가용성"
              value={needDraft.topic}
              onChange={(event) =>
                setNeedDraft({ ...needDraft, topic: event.target.value })
              }
            />
          </label>
          <label className="sm:col-span-2">
            <span className="label">고객 요구 원문</span>
            <input
              aria-label="새 조건 원문"
              className="input"
              value={needDraft.sourceText}
              onChange={(event) =>
                setNeedDraft({ ...needDraft, sourceText: event.target.value })
              }
            />
          </label>
          <label>
            <span className="label">요구값 (있으면)</span>
            <input
              aria-label="새 조건 요구값"
              className="input"
              value={needDraft.requestedValue}
              onChange={(event) =>
                setNeedDraft({
                  ...needDraft,
                  requestedValue: event.target.value,
                })
              }
            />
          </label>
          <label>
            <span className="label">구분</span>
            <select
              aria-label="새 조건 구분"
              className="input"
              value={needDraft.level}
              onChange={(event) =>
                setNeedDraft({
                  ...needDraft,
                  level: event.target.value as RfpRequirementLevel,
                })
              }
            >
              {LEVELS.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">적용 구간</span>
            <select
              aria-label="새 조건 적용 구간"
              className="input"
              value={needDraft.segmentId}
              onChange={(event) =>
                setNeedDraft({ ...needDraft, segmentId: event.target.value })
              }
            >
              <option value="">요청 전체 (공통)</option>
              {rfp.segments.map((segment) => (
                <option key={segment.id} value={segment.id}>
                  {segment.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-end">
            <button
              className="btn-primary"
              disabled={!needDraft.topic.trim() || !needDraft.sourceText.trim()}
              onClick={() => {
                save({
                  ...rfp,
                  requirements: [
                    ...rfp.requirements,
                    {
                      id: newId(),
                      topic: needDraft.topic.trim(),
                      sourceText: needDraft.sourceText.trim(),
                      level: needDraft.level,
                      requestedValue:
                        needDraft.requestedValue.trim() || undefined,
                      segmentIds: needDraft.segmentId
                        ? [needDraft.segmentId]
                        : [],
                      answer: "미답변",
                    },
                  ],
                });
                setNeedDraft({ ...needDraft, topic: "", sourceText: "" });
                setAdding("");
              }}
            >
              조건 저장
            </button>
          </div>
        </div>
      )}

      {(rfp.sources ?? []).length > 0 && (
        <div className="mt-3 text-[13px] text-sage-600">
          연결된 원본:{" "}
          {(rfp.sources ?? []).map((source) =>
            source.text ? (
              <details key={source.id} className="inline-block align-top">
                <summary className="link cursor-pointer">
                  {source.kind} · {source.name} ({source.receivedAt}) 원문 보기
                </summary>
                <ol className="mt-2 max-w-3xl list-decimal rounded-lg bg-sage-50 py-2 pl-9 pr-3 text-ink">
                  {source.text.split(/\r?\n/).map((line, index) => (
                    <li key={index} className="break-words">
                      {line || "\u00a0"}
                    </li>
                  ))}
                </ol>
              </details>
            ) : (
              <span key={source.id}>
                {source.kind} · {source.name} ({source.receivedAt}) · 원문은
                저장하지 않음
              </span>
            ),
          )}
        </div>
      )}

      {/* 구간 */}
      <div className="mt-4 overflow-x-auto rounded-lg border border-line">
        <table className="data-table min-w-[760px] [&_td]:px-3 [&_th]:px-3">
          <thead>
            <tr>
              <th className="whitespace-nowrap">계산</th>
              <th>구간</th>
              <th>양 끝단</th>
              <th>수량 · 대역폭</th>
              <th>구분</th>
              <th>개통</th>
              <th>상태</th>
            </tr>
          </thead>
          <tbody>
            {rfp.segments.map((segment) => (
              <tr key={segment.id} className="align-top">
                <td>
                  <input
                    type="checkbox"
                    aria-label={`${segment.name} 계산에 넣기`}
                    className="h-5 w-5 accent-teal-700"
                    checked={selectedIds.includes(segment.id)}
                    disabled={
                      locked ||
                      segment.status === "NO BID" ||
                      segment.role === "장래 확장"
                    }
                    onChange={() => toggleSegment(segment)}
                  />
                </td>
                <td>
                  <b className="block">{segment.name}</b>
                  <span className="block text-[13px] text-sage-500">
                    {segment.service}
                    {segment.externalId ? ` · ID ${segment.externalId}` : ""}
                  </span>
                </td>
                <td className="max-w-[260px] break-words">
                  {segment.aEnd}
                  {segment.zEnd ? (
                    <span className="block">↔ {segment.zEnd}</span>
                  ) : (
                    <span className="block text-[13px] text-sage-500">
                      한쪽 사이트만
                    </span>
                  )}
                  {segment.handoff && (
                    <span className="block text-[13px] text-sage-500">
                      인계: {segment.handoff}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap">
                  {segment.portSpeed ? `${segment.portSpeed} × ` : ""}
                  {segment.quantity} {segment.unit}
                  <span className="block text-[13px] text-sage-500">
                    {segment.totalCapacity
                      ? `합산 ${segment.totalCapacity}`
                      : segment.bandwidth || "대역폭 없음"}
                  </span>
                  {segment.portSpeed && segment.quantity > 1 && (
                    <span className="block text-[13px] text-sage-500">
                      장애 시 잔여:{" "}
                      {segment.residualOnFailure ?? "공급자 회신 전"}
                    </span>
                  )}
                </td>
                <td>
                  <Badge
                    tone={
                      segment.role === "필수"
                        ? "blue"
                        : segment.role === "대안"
                          ? "orange"
                          : "gray"
                    }
                  >
                    {roleText(segment)}
                  </Badge>
                </td>
                <td className="whitespace-nowrap text-[13px]">
                  희망 {segment.desiredRfs || "미정"}
                  <span className="block text-sage-500">
                    공급 {leadTimeText(segment.supplierLeadTime)}
                  </span>
                </td>
                <td>
                  <select
                    aria-label={`${segment.name} 상태`}
                    className="input h-9 w-28"
                    value={segment.status}
                    onChange={(event) =>
                      save(
                        setSegmentStatus(
                          rfp,
                          segment.id,
                          event.target.value as RfpSegmentStatus,
                          segment.statusNote,
                        ),
                      )
                    }
                  >
                    {SEGMENT_STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                  {segment.statusNote && (
                    <span className="mt-1 block max-w-[160px] text-xs text-sage-500">
                      {segment.statusNote}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 가격안 비교 */}
      <h4 className="mt-5 font-bold">
        가격안 비교{" "}
        <span className="sub-text font-normal">
          · 금액은 가격안 하나 안에서만 더합니다
        </span>
      </h4>
      <p className="mt-1 rounded-lg bg-teal-50 px-3 py-2 text-[13px] text-teal-900">
        지금 계산하는 구성:{" "}
        <b>
          {total.lines.map((line) => line.segment.name).join(" + ") ||
            "구간 없음"}
        </b>{" "}
        · <b>{total.option?.name ?? "가격안 없음"}</b> ·{" "}
        {total.option?.currency ?? ""}
        {total.option?.contractType === "IRU"
          ? " · IRU (월 요금 없음)"
          : ` · 월 합계 ${money(total.mrc, total.option?.currency)}`}
        {locked && " · 수주 확정"}
      </p>
      {problems.map((problem) => (
        <p
          key={problem}
          className="mt-1 text-[13px] font-semibold text-red-700"
        >
          {problem}
        </p>
      ))}
      <div className="mt-2 overflow-x-auto rounded-lg border border-line">
        <table className="data-table min-w-[720px] [&_td]:px-3 [&_th]:px-3">
          <thead>
            <tr>
              <th>구간</th>
              {rfp.options.map((option) => (
                <th key={option.id} className="text-right">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name={`option-${quote.id}`}
                      aria-label={`${option.name} 으로 계산`}
                      className="accent-teal-700"
                      checked={selection.optionId === option.id}
                      disabled={locked}
                      onChange={() =>
                        save({
                          ...rfp,
                          selection: { ...selection, optionId: option.id },
                        })
                      }
                    />
                    {option.name} · {option.currency}
                  </label>
                  <span className="block font-normal text-sage-500">
                    {option.kind}
                    {option.contractType === "IRU" ? " · IRU" : ""}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rfp.segments
              .filter((segment) => selectedIds.includes(segment.id))
              .map((segment) => (
                <tr key={segment.id} className="align-top">
                  <td>
                    <b>{segment.name}</b>
                    <span className="block text-[13px] text-sage-500">
                      {segment.quantity} {segment.unit}
                    </span>
                  </td>
                  {rfp.options.map((option) => {
                    const price = priceOf(rfp, segment.id, option.id);
                    const iru = option.contractType === "IRU";
                    const fields: Array<[keyof RfpPrice, string]> = iru
                      ? [
                          ["iruFee", "사용권 대가"],
                          ["omFeeYearly", "유지관리비(연)"],
                        ]
                      : [
                          ["mrc", "MRC"],
                          ["nrc", "NRC"],
                        ];
                    return (
                      <td key={option.id} className="min-w-[170px]">
                        {fields.map(([key, label]) => (
                          <label
                            key={key}
                            className="mb-1 flex items-center justify-end gap-2 text-[13px] text-sage-600"
                          >
                            {label}
                            <OptionalMoneyInput
                              aria-label={`${segment.name} ${option.name} ${label}`}
                              className="h-9 w-32"
                              placeholder="미정"
                              value={
                                (price?.[key] as number | null | undefined) ??
                                null
                              }
                              onChange={(value) =>
                                setPrice(segment.id, option.id, {
                                  [key]: value,
                                })
                              }
                            />
                          </label>
                        ))}
                        <span className="block text-right text-xs text-sage-500">
                          {price?.basis ?? `per ${segment.unit}`}
                          {(price?.charges ?? []).map(
                            (charge) =>
                              ` · ${charge.name} ${charge.included ? "포함" : "별도"}`,
                          )}
                          {price?.externalId ? ` · 행 ${price.externalId}` : ""}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-chrome font-semibold">
              <td>합계</td>
              {rfp.options.map((option) => {
                const sum = compared.find(
                  (item) => item.option?.id === option.id,
                );
                return (
                  <td
                    key={option.id}
                    className="whitespace-nowrap text-right tabular-nums"
                    data-option-total={option.name}
                  >
                    {!sum ? (
                      <span className="font-normal text-sage-400">
                        금액 없음
                      </span>
                    ) : option.contractType === "IRU" ? (
                      <>
                        사용권 {money(sum.iruFee, option.currency)}
                        <span className="block font-normal">
                          유지관리 연 {money(sum.omFeeYearly, option.currency)}
                        </span>
                      </>
                    ) : (
                      <>
                        월 {money(sum.mrc, option.currency)}
                        <span className="block font-normal">
                          일회성 {money(sum.nrc, option.currency)}
                        </span>
                        <span className="block font-normal text-sage-500">
                          {option.contractMonths}개월 전체{" "}
                          {money(sum.contractValue, option.currency)}
                        </span>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      {(rfp.rateCards ?? []).map((card) => (
        <div key={card.id} className="mt-3 rounded-lg border border-line p-3">
          <p className="font-bold">
            {card.name}{" "}
            <span className="sub-text font-normal">
              · {segmentName(card.segmentId)} · 포트 {card.portSpeed ?? "미정"}{" "}
              · {card.billing ?? "미정"} · burst {card.burstBasis ?? "미정"}
            </span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {card.tiers.map((tier) => (
              <span
                key={tier.commit}
                className={`rounded-lg border px-3 py-1.5 text-[13px] ${tier.initialReview ? "border-teal-600 bg-teal-50" : "border-line"}`}
              >
                <b>commit {tier.commit}</b> · 단가{" "}
                {money(tier.unitPrice, card.currency)}
                {tier.initialReview && (
                  <b className="ml-1 text-teal-800">초기 도입 검토</b>
                )}
              </span>
            ))}
          </div>
        </div>
      ))}

      {/* 기술·계약 조건 */}
      <h4 className="mt-5 font-bold">
        기술·계약 조건 {rfp.requirements.length}건{" "}
        <span className="sub-text font-normal">
          · 고객 요구와 공급자 답변을 따로 적습니다
        </span>
      </h4>
      <ul className="mt-2 divide-y divide-sage-100 rounded-lg border border-line">
        {rfp.requirements.map((requirement) => (
          <li
            key={requirement.id}
            className="grid gap-2 p-3 lg:grid-cols-[1fr_1.1fr]"
            data-requirement={requirement.id}
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5">
                <Badge
                  tone={
                    requirement.level === "필수"
                      ? "blue"
                      : requirement.level === "제외"
                        ? "red"
                        : "gray"
                  }
                >
                  {requirement.level}
                </Badge>
                <b>{requirement.topic}</b>
                <span className="text-[13px] text-sage-500">
                  {requirement.segmentIds.length
                    ? requirement.segmentIds.map(segmentName).join(", ")
                    : "요청 전체"}
                  {requirement.exceptSegmentIds?.length
                    ? ` (${requirement.exceptSegmentIds.map(segmentName).join(", ")} 제외)`
                    : ""}
                </span>
              </p>
              <p className="mt-1 break-words text-[13px] text-sage-700">
                고객 요구: “{requirement.sourceText}”
                {requirement.requestedValue && (
                  <b className="ml-1 text-ink">
                    요구값 {requirement.requestedValue}
                  </b>
                )}
                {requirement.sourceRef && (
                  <span className="ml-1 text-sage-500">
                    [{requirement.sourceRef}]
                  </span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <select
                aria-label={`${requirement.topic} 답변`}
                className="input h-9 w-36"
                value={requirement.answer}
                onChange={(event) => {
                  const answer = event.target.value as RfpAnswerStatus;
                  // 사유가 필요한 답은 사유 칸을 먼저 채우게 한다.
                  attempt(() =>
                    answerRequirement(rfp, requirement.id, {
                      answer,
                      offeredValue: requirement.offeredValue,
                      reason: requirement.reason,
                      reviewer: user ?? undefined,
                    }),
                  );
                }}
              >
                {ANSWERS.map((answer) => (
                  <option key={answer}>{answer}</option>
                ))}
              </select>
              <input
                aria-label={`${requirement.topic} 공급자 제안값`}
                className="input h-9 w-36"
                placeholder="공급자 제안값"
                defaultValue={requirement.offeredValue ?? ""}
                onBlur={(event) =>
                  event.target.value !== (requirement.offeredValue ?? "") &&
                  save({
                    ...rfp,
                    requirements: rfp.requirements.map((item) =>
                      item.id === requirement.id
                        ? {
                            ...item,
                            offeredValue:
                              event.target.value.trim() || undefined,
                          }
                        : item,
                    ),
                  })
                }
              />
              <input
                aria-label={`${requirement.topic} 차이·예외 사유`}
                className="input h-9 min-w-[180px] flex-1"
                placeholder="차이·예외 사유 (부분 동의·불가면 필수)"
                defaultValue={requirement.reason ?? ""}
                onBlur={(event) =>
                  event.target.value !== (requirement.reason ?? "") &&
                  save({
                    ...rfp,
                    requirements: rfp.requirements.map((item) =>
                      item.id === requirement.id
                        ? {
                            ...item,
                            reason: event.target.value.trim() || undefined,
                          }
                        : item,
                    ),
                  })
                }
              />
            </div>
          </li>
        ))}
        {!rfp.requirements.length && (
          <li className="p-3 text-sage-500">등록한 조건이 없습니다.</li>
        )}
      </ul>

      {/* 제출물 · 질문 · 변경본 */}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="font-bold">제출물 {rfp.deliverables.length}건</h4>
          <ul className="mt-2 space-y-2">
            {rfp.deliverables.map((deliverable) => (
              <li
                key={deliverable.id}
                className="rounded-lg border border-line p-3 text-[13px]"
              >
                <p>
                  <b>{deliverable.name}</b>{" "}
                  <span className="text-sage-500">
                    ·{" "}
                    {deliverable.phase === "제안"
                      ? "제안 단계 예상 자료"
                      : "개통 후 실측 자료"}{" "}
                    · {deliverable.segmentIds.map(segmentName).join(", ")}
                  </span>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`${deliverable.name} 상태`}
                    className="input h-9 w-32"
                    value={deliverable.status}
                    onChange={(event) =>
                      attempt(() =>
                        setDeliverable(
                          rfp,
                          deliverable.id,
                          event.target.value as RfpDeliverableStatus,
                          deliverable.fileName,
                        ),
                      )
                    }
                  >
                    {DELIVERABLE_STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                  <input
                    aria-label={`${deliverable.name} 자료 이름`}
                    className="input h-9 min-w-[150px] flex-1"
                    placeholder="등록한 자료 이름 (예: pathA.kmz)"
                    defaultValue={deliverable.fileName ?? ""}
                    onBlur={(event) =>
                      event.target.value !== (deliverable.fileName ?? "") &&
                      save({
                        ...rfp,
                        deliverables: rfp.deliverables.map((item) =>
                          item.id === deliverable.id
                            ? {
                                ...item,
                                fileName:
                                  event.target.value.trim() || undefined,
                                // 자료 이름을 지우면 첨부 완료를 유지하지 않는다.
                                status:
                                  !event.target.value.trim() &&
                                  item.status === "첨부 완료"
                                    ? "준비 중"
                                    : item.status,
                              }
                            : item,
                        ),
                      })
                    }
                  />
                </div>
              </li>
            ))}
            {!rfp.deliverables.length && (
              <li className="text-sage-500">요청된 제출물이 없습니다.</li>
            )}
          </ul>
        </div>
        <div>
          <h4 className="font-bold">확인할 질문 {rfp.questions.length}건</h4>
          <ul className="mt-2 space-y-2">
            {rfp.questions.map((question) => (
              <li
                key={question.id}
                className="rounded-lg border border-line p-3 text-[13px]"
              >
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-teal-700"
                    checked={question.resolved}
                    onChange={() =>
                      save({
                        ...rfp,
                        questions: rfp.questions.map((item) =>
                          item.id === question.id
                            ? { ...item, resolved: !item.resolved }
                            : item,
                        ),
                      })
                    }
                  />
                  <span>
                    <Badge tone={question.resolved ? "gray" : "orange"}>
                      {question.to}에게{" "}
                      {question.resolved ? "확인함" : "확인 필요"}
                    </Badge>{" "}
                    {question.text}
                    {question.sourceText && (
                      <span className="block text-sage-500">
                        원문: “{question.sourceText}”
                      </span>
                    )}
                  </span>
                </label>
              </li>
            ))}
            {!rfp.questions.length && (
              <li className="text-sage-500">남은 질문이 없습니다.</li>
            )}
          </ul>
          {(rfp.amendments ?? []).map((amendment) => (
            <div
              key={amendment.id}
              className="mt-3 rounded-lg border border-orange-300 bg-orange-50 p-3 text-[13px]"
            >
              <p className="font-bold">
                변경본 · {amendment.receivedAt} · {amendment.summary}
              </p>
              <ul className="mt-1">
                {amendment.changes.map((change) => (
                  <li key={`${change.segmentId}-${change.field}`}>
                    {segmentName(change.segmentId)} {FIELD_NAMES[change.field]}:{" "}
                    <s>{change.before}</s> → <b>{change.after}</b>
                  </li>
                ))}
              </ul>
              {amendment.appliedAt ? (
                <p className="mt-1 text-sage-600">
                  {amendment.appliedAt} 적용함. 이미 보낸 견적서에는 당시 조건이
                  남아 있습니다.
                </p>
              ) : (
                <button
                  className="btn-secondary mt-2"
                  onClick={() => save(applyAmendment(rfp, amendment.id, today))}
                >
                  차이를 확인했고, 이 구간에 적용
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** 수주: 고객이 채택한 구간과 가격안을 골라 그만큼만 계약으로 넘긴다. */
export function RfpAwardStep({
  quote,
  documentVersion,
}: {
  quote: Quote;
  documentVersion?: number;
}) {
  const { data, dispatch, today, user } = useApp();
  const rfp = quote.rfp as Rfp;
  const initial = currentSelection(rfp);
  const [optionId, setOptionId] = useState(initial.optionId);
  const [segmentIds, setSegmentIds] = useState(initial.segmentIds);
  const [error, setError] = useState("");
  const contracts = data.circuits.filter(
    (circuit) => circuit.linkedQuoteId === quote.id,
  );

  if (rfp.award)
    return (
      <>
        <p className="font-semibold text-teal-800">
          수주했습니다{quote.wonAt ? ` (${quote.wonAt})` : ""}. 채택{" "}
          {rfp.award.segmentIds.length}구간 ·{" "}
          {
            rfp.options.find((option) => option.id === rfp.award?.optionId)
              ?.name
          }{" "}
          · 계약 {contracts.length}건
        </p>
        <ul className="mt-3 divide-y divide-sage-100 rounded-lg border border-line">
          {contracts.map((circuit) => (
            <li
              key={circuit.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3"
            >
              <Link to={`/circuits/${circuit.id}`} className="link">
                {rfp.segments.find((s) => s.id === circuit.rfpSegmentId)
                  ?.name ?? "구간"}{" "}
                · {circuit.circuitNumber || "회선번호 미정"}
              </Link>
              <span className="text-[13px] text-sage-600">
                {circuit.serviceLabel} · {circuit.quantity} {circuit.unit} ·{" "}
                {circuit.contractMonths
                  ? `${circuit.contractMonths}개월`
                  : "약정 없음"}{" "}
                · 월 {money(circuit.monthlyPrice, circuit.currency)}
              </span>
              <Badge tone={circuit.status === "사용중" ? "green" : "orange"}>
                {circuit.status === "개통대기" ? "개통 대기" : circuit.status}
              </Badge>
            </li>
          ))}
        </ul>
        <p className="sub-text mt-3">
          채택하지 않은 구간과 다른 가격안은 계약으로 넘어가지 않았습니다.
        </p>
      </>
    );

  const award = { optionId, segmentIds };
  const problems = selectionProblems(rfp, award);
  const total = selectionTotal(rfp, award);
  const win = () => {
    try {
      const nextRfp = recordAward(rfp, award);
      const wonQuote: Quote = syncQuoteFromRfp({
        ...changeQuoteStatus(
          quote,
          "수주",
          `고객 수주 확정 (${total.lines.map((line) => line.segment.name).join(", ")} · ${total.option?.name ?? ""})`,
          user ?? "LineFlow",
          today,
        ),
        rfp: nextRfp,
        wonAt: quote.wonAt ?? today,
        updatedAt: today,
      });
      // 상태 변경과 계약 만들기를 한 번에 저장한다.
      dispatch({
        type: "addCircuitsForQuote",
        quote: wonQuote,
        circuits: awardContracts(
          wonQuote,
          nextRfp.award ?? award,
          data.circuits,
          today,
          documentVersion,
        ),
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "수주 처리 실패");
    }
  };
  return (
    <div className="mt-4 rounded-lg border border-line p-4">
      <p className="font-bold">고객이 채택한 구간과 가격안</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {rfp.segments.map((segment) => (
          <label
            key={segment.id}
            className="flex min-h-9 items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              aria-label={`${segment.name} 채택`}
              className="h-5 w-5 accent-teal-700"
              checked={withBundles(rfp, segmentIds).includes(segment.id)}
              disabled={
                segment.status === "NO BID" || segment.role === "장래 확장"
              }
              onChange={(event) =>
                setSegmentIds(
                  event.target.checked
                    ? [...segmentIds, segment.id]
                    : withBundles(rfp, segmentIds).filter(
                        (id) =>
                          id !== segment.id &&
                          (!segment.bundle ||
                            rfp.segments.find((s) => s.id === id)?.bundle !==
                              segment.bundle),
                      ),
                )
              }
            />
            {segment.name}
            <span className="text-[13px] text-sage-500">
              {segment.status === "NO BID" ? "NO BID" : segment.role}
            </span>
          </label>
        ))}
      </div>
      <label className="mt-3 block max-w-xs">
        <span className="label">채택한 가격안</span>
        <select
          aria-label="채택한 가격안"
          className="input"
          value={optionId}
          onChange={(event) => setOptionId(event.target.value)}
        >
          {rfp.options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} · {option.currency}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-3 text-sm">
        계약으로 넘어갈 것:{" "}
        <b>
          {total.lines.length}건 (
          {total.lines.map((line) => line.segment.name).join(", ") || "없음"})
        </b>{" "}
        · {total.option?.name} · 월 {money(total.mrc, total.option?.currency)}
      </p>
      {[...problems, error].filter(Boolean).map((problem) => (
        <p
          key={problem}
          className="mt-1 text-[13px] font-semibold text-red-700"
        >
          {problem}
        </p>
      ))}
      <button
        className="btn-primary mt-3"
        disabled={problems.length > 0}
        onClick={win}
      >
        이 구성으로 수주
      </button>
    </div>
  );
}
