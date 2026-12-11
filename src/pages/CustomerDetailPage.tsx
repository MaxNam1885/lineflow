import { money } from "../lib/rfp";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { won } from "../components/MoneyInput";
import { Badge } from "../components/Badge";
import { quoteStage } from "../lib/quoteStage";
import { latestSent } from "../lib/quoteDocument";
import { IN_PROGRESS_STATUSES, type Customer } from "../types";

/**
 * 고객사 한 곳의 연락처, 설치 사업장, 견적, 발송본, 회선, 계약 만료를 한 화면에서 본다.
 * 견적과 회선은 이름이 아니라 고객사 식별자(customerId)로 잇는다. 이름을 바꿔도 연결이 끊기지 않는다.
 */
export function CustomerDetailPage() {
  const { id } = useParams();
  const { data, today, dispatch } = useApp();
  const navigate = useNavigate();
  const customer = data.customers.find((item) => item.id === id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Customer | null>(null);
  const [site, setSite] = useState("");
  if (!customer)
    return (
      <div className="mx-auto max-w-3xl">
        <p>고객사를 찾을 수 없습니다.</p>
        <Link to="/quotes" className="link mt-3 inline-block">
          견적 목록으로
        </Link>
      </div>
    );
  const circuits = data.circuits.filter((item) => item.customerId === id);
  const quotes = data.quotes
    .filter((item) => item.customerId === id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const open = quotes.filter((item) =>
    IN_PROGRESS_STATUSES.includes(item.status),
  );
  const active = circuits.filter((item) => item.status === "사용중");
  // 원화 계약만 더한다. 다른 통화는 줄마다 따로 보여 준다.
  const total = active
    .filter((item) => !item.currency || item.currency === "KRW")
    .reduce((sum, item) => sum + item.monthlyPrice, 0);
  const expiring = (days: number) =>
    active.filter((item) => {
      const left = getContractStatus(
        item.contractEndDate,
        today,
        item.status,
      ).daysRemaining;
      return left !== null && left >= 0 && left <= days;
    }).length;
  // 견적에 적힌 설치 구간도 사업장 후보로 보여 준다(저장된 사업장과 겹치지 않는 것만).
  const sites = customer.sites ?? [];
  const seenSites = [
    ...new Set(
      [...quotes, ...circuits]
        .flatMap((item) => [item.parentAddress, item.childAddress])
        .filter((address) => address && !sites.includes(address)),
    ),
  ];
  const sentDocs = quotes
    .map((quote) => ({
      quote,
      document: latestSent(data.quoteDocuments ?? [], quote.id),
    }))
    .filter((item) => item.document)
    .sort((a, b) =>
      (b.document?.sentAt ?? "").localeCompare(a.document?.sentAt ?? ""),
    );
  const saveCustomer = (next: Customer) =>
    dispatch({ type: "upsertCustomer", customer: next });
  const field = (label: string, value?: string) => (
    <div>
      <dt className="sub-text">{label}</dt>
      <dd className="mt-0.5 font-medium">
        {value?.trim() ? value : <span className="text-sage-400">미입력</span>}
      </dd>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="page-title break-words">{customer.name}</h2>
          <p className="sub-text mt-0.5">
            {customer.industry || "업종 미입력"} · 진행 중 견적 {open.length}건
            · 운영 회선 {active.length}회선
          </p>
        </div>
        <button
          className="btn-primary"
          onClick={() => navigate(`/quotes/new?customer=${customer.id}`)}
        >
          + 이 고객사 견적 등록
        </button>
      </div>

      <section className="surface-card p-5">
        <div className="flex items-center justify-between">
          <h3 className="section-title">연락처</h3>
          {!editing && (
            <button
              className="link text-[13px]"
              onClick={() => {
                setDraft(customer);
                setEditing(true);
              }}
            >
              고객사 정보 수정
            </button>
          )}
        </div>
        {editing && draft ? (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["name", "고객사 이름"],
                  ["industry", "업종"],
                  ["contactName", "담당자 이름"],
                  ["contactPhone", "전화"],
                  ["contactEmail", "메일"],
                  ["memo", "메모"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  <span className="label">{label}</span>
                  <input
                    aria-label={label}
                    className="input"
                    value={draft[key] ?? ""}
                    onChange={(event) =>
                      setDraft({ ...draft, [key]: event.target.value })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <button
                className="btn-primary"
                disabled={!draft.name.trim()}
                onClick={() => {
                  saveCustomer({ ...draft, name: draft.name.trim() });
                  setEditing(false);
                }}
              >
                저장
              </button>
              <button
                className="btn-secondary"
                onClick={() => setEditing(false)}
              >
                취소
              </button>
            </div>
          </>
        ) : (
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            {field("담당자", customer.contactName)}
            {field("전화", customer.contactPhone)}
            {field("메일", customer.contactEmail)}
            {field("메모", customer.memo)}
          </dl>
        )}
      </section>

      <section className="surface-card p-5">
        <h3 className="section-title">설치 사업장</h3>
        {sites.length ? (
          <ul className="mt-3 divide-y divide-sage-100">
            {sites.map((item) => (
              <li
                key={item}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span className="break-words">{item}</span>
                <button
                  className="link shrink-0 text-[13px]"
                  onClick={() =>
                    saveCustomer({
                      ...customer,
                      sites: sites.filter((s) => s !== item),
                    })
                  }
                >
                  빼기
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sage-400">미입력</p>
        )}
        {seenSites.length > 0 && (
          <div className="mt-3">
            <p className="sub-text">
              이 고객사의 견적·회선에 적힌 주소입니다. 누르면 사업장으로
              저장합니다.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {seenSites.map((item) => (
                <button
                  key={item}
                  className="chip h-auto min-h-9 whitespace-normal py-1.5 text-left"
                  onClick={() =>
                    saveCustomer({ ...customer, sites: [...sites, item] })
                  }
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <input
            aria-label="새 사업장 주소"
            className="input"
            placeholder="사업장 주소 직접 추가"
            value={site}
            onChange={(event) => setSite(event.target.value)}
          />
          <button
            className="btn-secondary"
            disabled={!site.trim() || sites.includes(site.trim())}
            onClick={() => {
              saveCustomer({ ...customer, sites: [...sites, site.trim()] });
              setSite("");
            }}
          >
            추가
          </button>
        </div>
      </section>

      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 p-5 pb-3">
          <h3 className="section-title">견적 {quotes.length}건</h3>
          {sentDocs[0]?.document && (
            <p className="sub-text">
              최근 발송본:{" "}
              <Link
                className="link"
                to={`/quotes/${sentDocs[0].quote.id}/documents/${sentDocs[0].document.version}`}
              >
                {sentDocs[0].quote.quoteNumber} v{sentDocs[0].document.version}
              </Link>{" "}
              ({sentDocs[0].document.sentAt} 발송)
            </p>
          )}
        </div>
        {quotes.length ? (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[560px]">
              <thead>
                <tr>
                  <th>견적번호</th>
                  <th>회선</th>
                  <th>최근 발송본</th>
                  <th>지금 할 일</th>
                </tr>
              </thead>
              <tbody>
                {quotes.map((quote) => {
                  const stage = quoteStage(
                    quote,
                    (data.techRequests ?? []).find(
                      (request) => request.quoteId === quote.id,
                    ),
                    today,
                  );
                  const document = latestSent(
                    data.quoteDocuments ?? [],
                    quote.id,
                  );
                  return (
                    <tr key={quote.id}>
                      <td>
                        <Link className="link" to={`/quotes/${quote.id}`}>
                          {quote.quoteNumber}
                        </Link>
                      </td>
                      <td>
                        {quote.productType} {quote.specification} ·{" "}
                        {quote.circuitCount}회선 · {quote.contractMonths}개월
                      </td>
                      <td>
                        {document ? (
                          <Link
                            className="link"
                            to={`/quotes/${quote.id}/documents/${document.version}`}
                          >
                            v{document.version} · {document.sentAt}
                          </Link>
                        ) : (
                          <span className="text-sage-400">
                            발송 이력 미기록
                          </span>
                        )}
                      </td>
                      <td>
                        <Badge
                          tone={
                            stage.late
                              ? "red"
                              : stage.current === 6
                                ? "green"
                                : stage.waiting || stage.current === -1
                                  ? "gray"
                                  : "blue"
                          }
                        >
                          {stage.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 pb-5 text-sage-400">아직 견적이 없습니다.</p>
        )}
      </section>

      <section className="surface-card overflow-hidden">
        <div className="p-5 pb-3">
          <h3 className="section-title">
            회선·계약 {circuits.length}건{" "}
            <span className="sub-text font-normal">
              · 운영 중 월 회선료 합계 {won(total)}
            </span>
          </h3>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="sub-text">만료 조회</span>
            {[30, 90, 180].map((days) => (
              <Link
                key={days}
                className="chip"
                to={`/circuits?customer=${customer.id}&within=${days}`}
              >
                {days}일 이내
                <span className="tabular-nums opacity-70">
                  {expiring(days)}
                </span>
              </Link>
            ))}
            <Link
              className="link text-[13px]"
              to={`/circuits?customer=${customer.id}`}
            >
              이 고객사 회선 전체
            </Link>
          </div>
        </div>
        {circuits.length ? (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[560px]">
              <thead>
                <tr>
                  <th>회선번호</th>
                  <th>상품·규격</th>
                  <th>계약 만료일</th>
                  <th>상태</th>
                  <th className="text-right">월 회선료</th>
                </tr>
              </thead>
              <tbody>
                {circuits.map((item) => {
                  const status = getContractStatus(
                    item.contractEndDate,
                    today,
                    item.status,
                  );
                  return (
                    <tr key={item.id}>
                      <td>
                        <Link className="link" to={`/circuits/${item.id}`}>
                          {item.circuitNumber || "회선번호 미정"}
                        </Link>
                      </td>
                      <td>
                        {item.serviceLabel ?? item.productType}{" "}
                        {item.specification}
                      </td>
                      <td>{item.contractEndDate || "-"}</td>
                      <td>
                        <Badge
                          tone={
                            ["만료", "30일 이내", "무약정"].includes(
                              status.label,
                            )
                              ? "red"
                              : ["90일 이내", "개통 대기"].includes(
                                    status.label,
                                  )
                                ? "orange"
                                : "gray"
                          }
                        >
                          {status.label}
                          {status.daysRemaining !== null &&
                          status.label !== "정상"
                            ? ` · ${status.daysRemaining}일`
                            : ""}
                        </Badge>
                      </td>
                      <td className="text-right tabular-nums">
                        {money(item.monthlyPrice, item.currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 pb-5 text-sage-400">아직 회선이 없습니다.</p>
        )}
      </section>
    </div>
  );
}
