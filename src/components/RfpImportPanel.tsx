import { useMemo, useState } from "react";
import { Badge } from "./Badge";
import { extractRfp, RFP_MAIL_EXAMPLES } from "../lib/rfpExtract";
import type { Rfp } from "../types";

const EXAMPLES: Array<[keyof typeof RFP_MAIL_EXAMPLES, string]> = [
  ["darkFibre", "Dark fibre 이원화 (영문)"],
  ["threeGroups", "공통 A-end + 3구간"],
  ["macsecOff", "100G · MACsec 미적용"],
  ["macsecThrough", "100G · MACsec 투과"],
  ["traffic", "해외 트래픽 · DC 간 포트"],
];

/**
 * 요청 메일을 여러 구간 요청으로 읽어 검토한 뒤 저장한다.
 * 읽기는 이 브라우저 안에서만 한다. 읽은 값 옆에 원문 줄을 보여 주고, 뺄 것은 체크를 풀어 뺀다.
 */
export function RfpImportPanel({
  today,
  customerNames,
  onSave,
}: {
  today: string;
  /** 이미 있는 고객사 이름(자동 완성용) */
  customerNames: string[];
  /** 검토를 마친 요청, 고객사 이름, 함께 남길 원문(없으면 null) */
  onSave: (rfp: Rfp, customerName: string, sourceText: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [read, setRead] = useState("");
  const [off, setOff] = useState<Set<string>>(new Set());
  const [keep, setKeep] = useState(false);
  const [error, setError] = useState("");
  const [customer, setCustomer] = useState("");
  const result = useMemo(
    () => (read ? extractRfp(read, today) : null),
    [read, today],
  );
  const toggle = (key: string) => {
    const next = new Set(off);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setOff(next);
  };
  const lineOf = (sourceRef?: string) => {
    const number = Number(sourceRef?.match(/\d+/)?.[0]);
    return number ? (read.split(/\r?\n/)[number - 1]?.trim() ?? "") : "";
  };
  const row = (
    key: string,
    title: React.ReactNode,
    sourceRef?: string,
    quote?: string,
  ) => (
    <li key={key} className="flex items-start gap-2 py-2">
      <input
        type="checkbox"
        aria-label={`${key} 넣기`}
        className="mt-0.5 h-5 w-5 shrink-0 accent-teal-700"
        checked={!off.has(key)}
        onChange={() => toggle(key)}
      />
      <span className={`min-w-0 ${off.has(key) ? "opacity-40" : ""}`}>
        <span className="block break-words">{title}</span>
        {(sourceRef || quote) && (
          <span className="block break-words text-xs text-sage-500">
            {sourceRef ? `[${sourceRef}] ` : ""}“{quote ?? lineOf(sourceRef)}”
          </span>
        )}
      </span>
    </li>
  );
  const group = (title: string, count: number, children: React.ReactNode) => (
    <div className="rounded-lg border border-line p-3">
      <p className="font-bold">
        {title} <span className="sub-text font-normal">{count}건</span>
      </p>
      {count ? (
        <ul className="mt-1 divide-y divide-sage-100 text-[13px]">
          {children}
        </ul>
      ) : (
        <p className="mt-1 text-[13px] text-sage-500">
          메일에서 찾지 못했습니다. 저장한 뒤 직접 추가할 수 있습니다.
        </p>
      )}
    </div>
  );

  const save = () => {
    if (!result) return;
    const { rfp } = result;
    const segments = rfp.segments.filter((s) => !off.has(`구간 ${s.id}`));
    const ids = new Set(segments.map((s) => s.id));
    if (!customer.trim()) {
      setError("고객사 이름을 넣어 주세요.");
      return;
    }
    onSave(
      {
        ...rfp,
        segments,
        options: rfp.options.filter((o) => !off.has(`가격안 ${o.id}`)),
        requirements: rfp.requirements
          .filter((r) => !off.has(`조건 ${r.id}`))
          .map((r) => ({
            ...r,
            segmentIds: r.segmentIds.filter((id) => ids.has(id)),
          })),
        deliverables: rfp.deliverables
          .filter((d) => !off.has(`제출물 ${d.id}`))
          .map((d) => ({
            ...d,
            segmentIds: d.segmentIds.filter((id) => ids.has(id)),
          })),
        questions: rfp.questions.filter((q) => !off.has(`질문 ${q.id}`)),
        rateCards: (rfp.rateCards ?? []).filter((card) =>
          ids.has(card.segmentId),
        ),
      },
      customer.trim(),
      keep ? read : null,
    );
  };

  return (
    <section className="surface-card p-5" aria-label="여러 구간 요청 읽기">
      <h3 className="section-title">여러 구간 요청(RFP) 메일 읽기</h3>
      <p className="sub-text mt-0.5">
        구간이 여러 개이거나 약정·구성을 비교해 달라는 메일을 붙여 넣으세요.
        한글·영문 모두 됩니다. 이 브라우저 안에서만 읽습니다.
      </p>
      <textarea
        aria-label="RFP 메일 원문"
        className="input mt-3 h-auto py-2"
        rows={7}
        placeholder="요청 메일 본문을 붙여 넣으세요"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          className="btn-primary"
          disabled={!text.trim()}
          onClick={() => {
            setRead(text);
            setOff(new Set());
            setError("");
          }}
        >
          구간·대안·조건으로 읽기
        </button>
        <select
          aria-label="가상 메일 예시"
          className="input h-11 w-56"
          value=""
          onChange={(event) => {
            const key = event.target.value as keyof typeof RFP_MAIL_EXAMPLES;
            if (RFP_MAIL_EXAMPLES[key]) setText(RFP_MAIL_EXAMPLES[key]);
          }}
        >
          <option value="">가상 메일 예시 넣기…</option>
          {EXAMPLES.map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {result && (
        <div className="mt-4" data-rfp-review>
          <p className="rounded-lg bg-teal-50 px-3 py-2 text-[13px] text-teal-900">
            읽은 결과입니다. 원문과 견줘 보고, 틀린 것은 체크를 풀어 빼 주세요.
            금액과 공급자 답변은 메일에서 만들지 않습니다. 저장한 뒤 직접
            넣습니다.
            {result.rfp.customerRef && (
              <b className="ml-1">고객 요청번호 {result.rfp.customerRef}</b>
            )}
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {group(
              "구간",
              result.rfp.segments.length,
              result.rfp.segments.map((s) =>
                row(
                  `구간 ${s.id}`,
                  <>
                    <b>{s.name}</b> · {s.service} · {s.aEnd || "A-end 미기재"}
                    {s.zEnd ? ` ↔ ${s.zEnd}` : ""} ·{" "}
                    {s.portSpeed ? `${s.portSpeed} × ` : ""}
                    {s.quantity} {s.unit}
                    {s.bandwidth ? ` · ${s.bandwidth}` : ""}{" "}
                    <Badge
                      tone={
                        s.role === "필수"
                          ? "blue"
                          : s.role === "대안"
                            ? "orange"
                            : "gray"
                      }
                    >
                      {s.bundle
                        ? "필수 · 함께 제공"
                        : s.choiceGroup
                          ? "대안 · 하나만 선택"
                          : s.role}
                    </Badge>
                    {s.desiredRfs ? ` · 희망 RFS ${s.desiredRfs}` : ""}
                  </>,
                  s.sourceRef,
                ),
              ),
            )}
            {group(
              "가격 대안",
              result.rfp.options.length + (result.rfp.rateCards ?? []).length,
              <>
                {result.rfp.options.map((o) =>
                  row(
                    `가격안 ${o.id}`,
                    <>
                      <b>{o.name}</b> · {o.kind}
                      {o.contractType === "IRU" ? " · IRU" : ""}
                      {o.termNote && o.contractType !== "IRU"
                        ? " · 자동 연장 조건 있음"
                        : ""}
                    </>,
                    o.sourceRef,
                  ),
                )}
                {(result.rfp.rateCards ?? []).map((card) => (
                  <li key={card.id} className="py-2">
                    <b>{card.name}</b>:{" "}
                    {card.tiers
                      .map(
                        (tier) =>
                          `${tier.commit}${tier.initialReview ? " (초기 검토)" : ""}`,
                      )
                      .join(" · ")}
                  </li>
                ))}
              </>,
            )}
            {group(
              "기술·계약 조건",
              result.rfp.requirements.length,
              result.rfp.requirements.map((r) =>
                row(
                  `조건 ${r.id}`,
                  <>
                    <Badge
                      tone={
                        r.level === "필수"
                          ? "blue"
                          : r.level === "제외"
                            ? "red"
                            : "gray"
                      }
                    >
                      {r.level}
                    </Badge>{" "}
                    <b>{r.topic}</b>
                    {r.requestedValue ? ` · 요구값 ${r.requestedValue}` : ""}
                    {r.answer === "고객 확인 필요" && (
                      <b className="ml-1 text-orange-700">고객 확인 필요</b>
                    )}
                  </>,
                  r.sourceRef,
                  r.sourceText,
                ),
              ),
            )}
            <div className="space-y-3">
              {group(
                "제출물",
                result.rfp.deliverables.length,
                result.rfp.deliverables.map((d) =>
                  row(
                    `제출물 ${d.id}`,
                    <>
                      <b>{d.name}</b> · {d.status}
                    </>,
                    d.sourceRef,
                  ),
                ),
              )}
              {group(
                "확인할 질문",
                result.rfp.questions.length,
                result.rfp.questions.map((q) =>
                  row(
                    `질문 ${q.id}`,
                    <>
                      {q.to}에게: {q.text}
                    </>,
                    undefined,
                    q.sourceText,
                  ),
                ),
              )}
              <div className="rounded-lg border border-orange-300 bg-orange-50 p-3 text-[13px]">
                <p className="font-bold">
                  자동으로 읽지 못한 줄 {result.unread.length}건
                </p>
                {result.unread.length ? (
                  <ul className="mt-1 space-y-0.5">
                    {result.unread.map((line) => (
                      <li key={line.line} className="break-words">
                        [메일 {line.line}행] {line.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1">없습니다.</p>
                )}
                <p className="mt-1 text-sage-600">
                  필요한 내용이면 저장한 뒤 “구간 추가 · 기술 조건 추가”로 직접
                  넣어 주세요.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-[13px] text-sage-600">
              고객사
              <input
                aria-label="RFP 고객사 이름"
                className="input h-11 w-56"
                list="rfp-customer-names"
                placeholder="고객사 이름"
                value={customer}
                onChange={(event) => setCustomer(event.target.value)}
              />
              <datalist id="rfp-customer-names">
                {customerNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </label>
            <button className="btn-primary" onClick={save}>
              검토한 내용으로 요청 등록
            </button>
            <label className="flex items-center gap-2 text-[13px] text-sage-600">
              <input
                type="checkbox"
                checked={keep}
                onChange={(event) => setKeep(event.target.checked)}
              />
              메일 원문도 이 요청에 저장
            </label>
            {error && (
              <span
                role="alert"
                className="text-[13px] font-semibold text-red-700"
              >
                {error}
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
