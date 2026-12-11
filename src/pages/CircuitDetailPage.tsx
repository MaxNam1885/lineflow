import { money } from "../lib/rfp";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { activateCircuit, createRenewalQuote } from "../lib/workflows";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";
import { type RenewalStatus } from "../types";
import { completeRenewal } from "../lib/contractManagement";

export function CircuitDetailPage() {
  const { id } = useParams();
  const { data, today, dispatch } = useApp();
  const navigate = useNavigate();
  const c = data.circuits.find((x) => x.id === id);
  const [number, setNumber] = useState(c?.circuitNumber ?? "");
  const [activation, setActivation] = useState(today);
  if (!c)
    return (
      <div className="mx-auto max-w-3xl">
        <p>회선을 찾을 수 없습니다.</p>
        <Link to="/circuits" className="link mt-3 inline-block">
          회선 목록으로
        </Link>
      </div>
    );
  const customer = data.customers.find((x) => x.id === c.customerId);
  const quote = data.quotes.find((x) => x.id === c.linkedQuoteId);
  const status = getContractStatus(c.contractEndDate, today, c.status);
  const waiting = c.status === "개통대기";
  const renewable =
    c.status === "사용중" &&
    ["만료", "30일 이내", "90일 이내", "180일 이내"].includes(status.label);
  const save = (next: typeof c) =>
    dispatch({ type: "upsertCircuit", circuit: next });
  // 같은 업무용 회선번호를 쓰는 다른 회선이 있으면 정산 연결이 헷갈린다.
  const sameNumber =
    number.trim() &&
    data.circuits.some(
      (other) => other.id !== c.id && other.circuitNumber === number.trim(),
    );
  const rows: Array<[string, React.ReactNode]> = [
    [
      "고객사",
      customer ? (
        <Link className="link" to={`/customers/${customer.id}`}>
          {customer.name}
        </Link>
      ) : (
        "-"
      ),
    ],
    ["상품·규격", `${c.serviceLabel ?? c.productType} ${c.specification}`],
    ["상위국", c.parentAddress || "미입력"],
    ["하위국", c.childAddress || "미입력"],
    [
      c.rfpSegmentId
        ? `월 요금 (${c.quantity ?? 1} ${c.unit ?? "회선"} 합계)`
        : "회선당 월 회선료",
      money(c.monthlyPrice, c.currency),
    ],
    [
      "회선당 월 원가",
      c.monthlyCost === undefined ? "미입력" : money(c.monthlyCost, c.currency),
    ],
    [
      "원래 견적",
      quote ? (
        <Link className="link" to={`/quotes/${quote.id}`}>
          {quote.quoteNumber}
          {c.quoteLineNo
            ? ` · ${c.quoteLineNo}/${quote.circuitCount}번 회선`
            : ""}
          {c.quoteDocumentVersion ? ` · 견적서 v${c.quoteDocumentVersion}` : ""}
        </Link>
      ) : (
        "연결된 견적 없음"
      ),
    ],
    ["수주일", c.orderDate || "-"],
    ["개통 예정일", c.plannedActivationDate || "미정"],
    ["실제 개통일", c.activationDate || (waiting ? "개통 전" : "-")],
    ["약정 시작일", c.contractStartDate || (waiting ? "개통일부터" : "-")],
    [
      "약정 종료일",
      c.contractEndDate ||
        (waiting ? `개통 후 ${c.contractMonths ?? "-"}개월` : "-"),
    ],
    ["담당자", c.manager || "미지정"],
    ["메모", c.memo || "-"],
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <Link to="/circuits" className="link text-[13px]">
        ← 회선 목록
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="page-title break-words">
            {c.circuitNumber || "회선번호 미정"}
          </h2>
          <p className="mt-1 text-[15px] font-medium text-sage-700">
            {customer?.name ?? "고객사 미지정"} · {c.productType}{" "}
            {c.specification}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            tone={
              ["만료", "30일 이내", "무약정"].includes(status.label)
                ? "red"
                : ["90일 이내", "개통 대기"].includes(status.label)
                  ? "orange"
                  : "gray"
            }
          >
            {status.label}
            {status.daysRemaining !== null
              ? ` · ${status.daysRemaining}일`
              : ""}
          </Badge>
          {c.renewalStatus === "재약정 완료" && !c.renewalConfirmed && (
            <button
              className="btn-primary"
              onClick={() => {
                const start =
                  window.prompt(
                    "새 약정 시작일 (YYYY-MM-DD)",
                    c.contractEndDate,
                  ) ?? "";
                const months = Number(window.prompt("새 약정기간(개월)", "36"));
                const end = window.prompt("새 약정 종료일 (YYYY-MM-DD)") ?? "";
                if (!start || !end || !months) return;
                save(completeRenewal(c, start, end, months, today));
              }}
            >
              새 약정 반영
            </button>
          )}
          {renewable && (
            <button
              className="btn-primary"
              onClick={() => {
                const year = today.slice(0, 4);
                const last = data.quotes
                  .map((q) =>
                    q.quoteNumber.match(new RegExp(`^Q-${year}-(\\d+)$`)),
                  )
                  .reduce(
                    (max, match) => Math.max(max, match ? Number(match[1]) : 0),
                    0,
                  );
                const renewalQuote = createRenewalQuote(
                  c,
                  `Q-${year}-${String(last + 1).padStart(3, "0")}`,
                  today,
                );
                dispatch({ type: "upsertQuote", quote: renewalQuote });
                navigate(`/quotes/${renewalQuote.id}`);
              }}
            >
              재약정 견적 만들기
            </button>
          )}
          <button
            className="btn-secondary"
            onClick={() => navigate(`/circuits/${c.id}/edit`)}
          >
            수정
          </button>
        </div>
      </div>

      {/* 번호 미정·개통 대기 회선이 해야 할 일 */}
      {(waiting || !c.circuitNumber) && c.status !== "해지" && (
        <section className="surface-card mt-4 border-teal-500 p-5">
          <h3 className="section-title">개통 준비</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label>
                <span className="label">
                  업무용 회선번호 (정산 파일에 나오는 번호)
                </span>
                <input
                  aria-label="업무용 회선번호"
                  className="input"
                  placeholder="아직 받지 못했으면 비워 두세요"
                  value={number}
                  onChange={(event) => setNumber(event.target.value)}
                />
              </label>
              {sameNumber && (
                <p className="mt-1 text-[13px] font-semibold text-orange-700">
                  같은 번호를 쓰는 회선이 이미 있습니다. 정산에서 확인 필요로
                  표시됩니다.
                </p>
              )}
              <button
                className="btn-secondary mt-2"
                disabled={number.trim() === c.circuitNumber}
                onClick={() => save({ ...c, circuitNumber: number.trim() })}
              >
                회선번호 저장
              </button>
            </div>
            {waiting && (
              <div>
                <label>
                  <span className="label">개통 예정일</span>
                  <input
                    aria-label="개통 예정일"
                    type="date"
                    className="input"
                    value={c.plannedActivationDate ?? ""}
                    onChange={(event) =>
                      save({ ...c, plannedActivationDate: event.target.value })
                    }
                  />
                </label>
                <label className="mt-3 block">
                  <span className="label">실제 개통일</span>
                  <input
                    aria-label="실제 개통일"
                    type="date"
                    className="input"
                    max={today}
                    value={activation}
                    onChange={(event) => setActivation(event.target.value)}
                  />
                </label>
                <button
                  className="btn-primary mt-2"
                  disabled={!activation}
                  onClick={() => save(activateCircuit(c, activation))}
                >
                  개통 처리 (이날부터 약정 {c.contractMonths ?? "-"}개월)
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="surface-card mt-4 p-5">
        <h3 className="section-title">계약 정보</h3>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="sub-text">{label}</dt>
              <dd className="mt-0.5 break-words font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {c.status === "사용중" && (
        <section className="surface-card mt-4 p-5">
          <h3 className="section-title">재약정 진행</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label>
              <span className="label">진행 상태</span>
              <select
                className="input"
                value={c.renewalStatus ?? "미착수"}
                onChange={(event) =>
                  save({
                    ...c,
                    renewalStatus: event.target.value as RenewalStatus,
                  })
                }
              >
                {[
                  "미착수",
                  "고객 접촉",
                  "조건 검토",
                  "재약정 견적",
                  "협상 중",
                  "재약정 완료",
                  "재약정 실패",
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">다음 영업 활동일</span>
              <input
                className="input"
                type="date"
                value={c.nextActivityDate ?? ""}
                onChange={(event) =>
                  save({ ...c, nextActivityDate: event.target.value })
                }
              />
            </label>
            <label className="sm:col-span-2">
              <span className="label">협상 메모</span>
              <textarea
                className="input h-auto py-2"
                rows={2}
                defaultValue={c.renewalMemo ?? ""}
                onBlur={(event) =>
                  save({ ...c, renewalMemo: event.target.value })
                }
              />
            </label>
          </div>
          {(c.contractHistory ?? []).length > 0 && (
            <p className="sub-text mt-3">
              이전 약정:{" "}
              {(c.contractHistory ?? [])
                .map(
                  (item) =>
                    `${item.contractStartDate || "?"} ~ ${item.contractEndDate || "?"}`,
                )
                .join(" / ")}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
