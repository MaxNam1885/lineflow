import { RfpImportPanel } from "../components/RfpImportPanel";
import { RFP_SAMPLES } from "../lib/rfpSamples";
import { syncQuoteFromRfp } from "../lib/rfp";
import { useMemo, useState } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useApp } from "../context/AppContext";
import {
  CIRCUIT_SPECS,
  CONTRACT_MONTHS,
  PRODUCT_TYPES,
  type Customer,
  type Rfp,
  type Quote,
} from "../types";
import { OptionalMoneyInput, won } from "../components/MoneyInput";
import { ProfitSummary } from "../components/ProfitSummary";
import { createTechRequest } from "../lib/techRequest";
import { changeQuoteStatus } from "../lib/quoteManagement";
import { amountsOf, withAmounts, type Amounts } from "../lib/quoteCosts";
import { REQUEST_EXAMPLE } from "../lib/requestParser";
import {
  extractRequest,
  type ExtractedValues,
  type Extraction,
} from "../lib/requestExtract";

type FieldKey = keyof ExtractedValues;
const FIELD_LABELS: Record<FieldKey, string> = {
  productType: "상품",
  specification: "회선 규격",
  circuitCount: "회선 수",
  contractMonths: "약정기간",
  parentAddress: "상위국 주소",
  childAddress: "하위국 주소",
};

/** 직접 고친 값과 글에서 읽은 값이 다를 때, 바꿀지 물어볼 항목 */
interface Conflict {
  key: FieldKey;
  current: string;
  next: string;
  apply: () => void;
}

export function QuoteFormPage() {
  const { data, dispatch, today, user } = useApp();
  const { id } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const existing = data.quotes.find((q) => q.id === id);
  const simulator = (location.state as { simulator?: Partial<Quote> } | null)
    ?.simulator;
  // 고객사 화면에서 넘어오면 그 고객사를 골라 둔다. 그 밖에는 아무도 고르지 않고 시작한다.
  const presetCustomer = data.customers.find(
    (customer) => customer.id === params.get("customer"),
  );
  const initial = useMemo<Quote>(() => {
    if (existing) return existing;
    const year = today.slice(0, 4);
    const last = data.quotes
      .map((q) => q.quoteNumber.match(new RegExp(`^Q-${year}-(\\d+)$`)))
      .reduce((max, match) => Math.max(max, match ? Number(match[1]) : 0), 0);
    return {
      id: crypto.randomUUID(),
      quoteNumber: `Q-${year}-${String(last + 1).padStart(3, "0")}`,
      customerId: presetCustomer?.id ?? "",
      productType: "전용회선",
      parentAddress: "",
      childAddress: "",
      specification: "100M",
      circuitCount: simulator?.circuitCount ?? 1,
      contractMonths: simulator?.contractMonths ?? 36,
      monthlyPrice: 0,
      monthlyCost: 0,
      investmentCost: 0,
      status: "견적요청",
      quoteDate: today,
      lastContactDate: "",
      nextFollowUpDate: "",
      memo: "",
      createdAt: today,
      updatedAt: today,
      owner: user ?? undefined,
    };
    // 화면을 처음 열 때 한 번만 정한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);
  const [form, setForm] = useState(initial);
  const existingRequest = (data.techRequests ?? []).find(
    (item) => item.quoteId === existing?.id,
  );
  // 세 금액은 빈칸(아직 모름)과 0원을 구분해 따로 들고 있는다.
  const [amounts, setAmounts] = useState<Amounts>(() =>
    existing
      ? amountsOf(existing, existingRequest)
      : {
          monthlyPrice: simulator?.monthlyPrice ?? null,
          monthlyCost: simulator?.monthlyCost ?? null,
          investmentCost: simulator?.investmentCost ?? null,
        },
  );
  const [newCustomer, setNewCustomer] = useState("");
  const [rfpOpen, setRfpOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // 자동 채우기
  const [requestText, setRequestText] = useState("");
  const [keepText, setKeepText] = useState(false);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [filled, setFilled] = useState<Set<string>>(new Set());
  // 사람이 직접 고친 칸. 자동 채우기가 말없이 덮어쓰지 않는다.
  const [touched, setTouched] = useState<Set<string>>(new Set());

  const update = <K extends keyof Quote>(key: K, value: Quote[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setTouched((current) => new Set(current).add(key));
    setFilled((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    setErrors((current) => ({ ...current, [key]: "" }));
  };
  const pickCustomer = (customerId: string, byHand = true) => {
    setForm((current) => ({ ...current, customerId }));
    setNewCustomer("");
    setErrors((current) => ({ ...current, customer: "" }));
    if (byHand) setTouched((current) => new Set(current).add("customer"));
  };
  const typeNewCustomer = (name: string, byHand = true) => {
    setNewCustomer(name);
    if (name) setForm((current) => ({ ...current, customerId: "" }));
    setErrors((current) => ({ ...current, customer: "" }));
    if (byHand) setTouched((current) => new Set(current).add("customer"));
  };
  const mark = (key: string) =>
    filled.has(key) ? " border-teal-500 bg-teal-50" : "";

  /** 글을 브라우저 안에서 읽어 양식에 채운다. 글은 어디로도 보내지 않는다. */
  const autoFill = () => {
    const result = extractRequest(requestText, data.customers);
    const nextForm = { ...form };
    const nextFilled = new Set<string>();
    const nextConflicts: Conflict[] = [];
    const show = (key: FieldKey, value: unknown) =>
      key === "contractMonths"
        ? `${value}개월`
        : key === "circuitCount"
          ? `${value}회선`
          : String(value || "빈칸");
    for (const key of Object.keys(result.values) as FieldKey[]) {
      const value = result.values[key];
      if (value === undefined) continue;
      if (touched.has(key) && form[key] !== value) {
        nextConflicts.push({
          key,
          current: show(key, form[key]),
          next: show(key, value),
          apply: () => {
            setForm((current) => ({ ...current, [key]: value }));
            setFilled((current) => new Set(current).add(key));
          },
        });
        continue;
      }
      (nextForm as Record<string, unknown>)[key] = value;
      nextFilled.add(key);
    }
    // 고객사는 정확히 하나로 읽혔을 때만 고른다.
    const customerTouched =
      touched.has("customer") && (form.customerId || newCustomer);
    if (!customerTouched) {
      if (result.customer.exact) {
        nextForm.customerId = result.customer.exact.id;
        setNewCustomer("");
        nextFilled.add("customerId");
      } else if (
        result.customer.readName &&
        !result.customer.candidates.length
      ) {
        nextForm.customerId = "";
        setNewCustomer(result.customer.readName);
        nextFilled.add("newCustomer");
      }
    }
    setForm(nextForm);
    setFilled(nextFilled);
    setConflicts(nextConflicts);
    setExtraction(result);
    setErrors({});
  };
  const placeAddress = (
    address: string,
    key: "parentAddress" | "childAddress",
  ) => {
    setForm((current) => ({ ...current, [key]: address }));
    setFilled((current) => new Set(current).add(key));
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  /** 메일에서 읽어 검토한 여러 구간 요청을 등록하고 바로 연다. */
  const saveRfp = (
    rfp: Rfp,
    customerName: string,
    sourceText: string | null,
  ) => {
    const same = data.customers.find((item) => item.name === customerName);
    const customer: Customer = same ?? {
      id: crypto.randomUUID(),
      name: customerName,
      industry: "미분류",
      memo: "견적 등록 시 추가",
      createdAt: today,
    };
    const quote = syncQuoteFromRfp({
      ...initial,
      customerId: customer.id,
      owner: user ?? undefined,
      entered: {
        monthlyPrice: false,
        monthlyCost: false,
        investmentCost: false,
      },
      rfp: {
        ...rfp,
        // 원문은 담당자가 저장을 골랐을 때만 남긴다.
        sources: [
          {
            id: "mail-1",
            kind: "메일",
            name: "요청 메일",
            receivedAt: today,
            ...(sourceText ? { text: sourceText } : {}),
          },
        ],
      },
    });
    dispatch({ type: "upsertQuote", quote, customer });
    navigate(`/quotes/${quote.id}`);
  };

  /** 가상 사례를 여러 구간 요청으로 등록하고 바로 연다. 값은 모두 지어낸 것이다. */
  const startFromSample = (key: string) => {
    const sample = RFP_SAMPLES.map((build) => build(today)).find(
      (item) => item.key === key,
    );
    if (!sample) return;
    const same = data.customers.find(
      (item) => item.name === sample.customerName,
    );
    const customer: Customer = same ?? {
      id: crypto.randomUUID(),
      name: sample.customerName,
      industry: "미분류",
      memo: "가상 RFP 사례",
      createdAt: today,
    };
    const quote = syncQuoteFromRfp({
      ...initial,
      customerId: customer.id,
      owner: user ?? undefined,
      memo: `가상 사례: ${sample.title}`,
      entered: {
        monthlyPrice: false,
        monthlyCost: false,
        investmentCost: false,
      },
      rfp: sample.rfp,
    });
    dispatch({ type: "upsertQuote", quote, customer });
    navigate(`/quotes/${quote.id}`);
  };

  const save = () => {
    const next: Record<string, string> = {};
    if (!form.customerId && !newCustomer.trim())
      next.customer = "고객사를 고르거나 새 고객사 이름을 입력하세요.";
    if (!form.parentAddress.trim())
      next.parentAddress = "상위국 주소를 입력하세요.";
    if (!form.childAddress.trim())
      next.childAddress = "하위국 주소를 입력하세요.";
    if (!Number.isInteger(form.circuitCount) || form.circuitCount < 1)
      next.circuitCount = "회선 수는 1 이상의 정수로 입력하세요.";
    setErrors(next);
    if (Object.keys(next).length) {
      // 문제가 있는 첫 칸으로 간다.
      window.setTimeout(
        () =>
          document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(),
        0,
      );
      return;
    }
    setSaving(true);
    let customerId = form.customerId;
    let customer: Customer | undefined;
    if (!customerId) {
      // 같은 이름의 고객사가 이미 있으면 새로 만들지 않고 그 고객사에 잇는다.
      const name = newCustomer.trim();
      const same = data.customers.find((item) => item.name === name);
      customerId = same?.id ?? crypto.randomUUID();
      if (!same)
        customer = {
          id: customerId,
          name,
          industry: "미분류",
          memo: "견적 등록 시 추가",
          createdAt: today,
          sites: [form.parentAddress, form.childAddress].filter(Boolean),
        };
    }
    let saved: Quote = withAmounts(
      {
        ...form,
        customerId,
        // 담당자가 비어 있으면 저장하는 사람(로그인 아이디)을 담당자로 둔다.
        owner: form.owner ?? user ?? undefined,
        updatedAt: today,
        // 원문은 담당자가 저장을 골랐을 때만 남긴다.
        ...(keepText && requestText.trim()
          ? { requestText: requestText.trim() }
          : {}),
      },
      amounts,
    );
    // 새 견적 요청이면 기술팀 투자비 요청을 함께 만들고 기술검토 단계로 넘긴다.
    const techRequest =
      !existing && saved.status === "견적요청"
        ? createTechRequest(
            saved,
            data.techRequests ?? [],
            today,
            crypto.randomUUID(),
          )
        : null;
    if (techRequest)
      saved = changeQuoteStatus(
        saved,
        "기술검토",
        "투자비 요청 자동 생성",
        "LineFlow",
        today,
      );
    dispatch({ type: "upsertQuote", quote: saved, customer });
    if (techRequest)
      dispatch({ type: "upsertTechRequest", request: techRequest });
    navigate(`/quotes/${saved.id}`);
  };

  const error = (key: string) =>
    errors[key] ? (
      <p role="alert" className="mt-1 text-[13px] font-semibold text-red-700">
        {errors[key]}
      </p>
    ) : null;
  const required = <span className="ml-0.5 text-red-600">*</span>;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="page-title">
            {existing ? "견적 수정" : "견적 요청 등록"}
          </h2>
          <p className="sub-text mt-0.5">
            {form.quoteNumber} · <span className="text-red-600">*</span> 표시는
            꼭 넣어야 하는 항목입니다.
          </p>
        </div>
        {!existing && (
          <button
            className="btn-secondary ml-auto"
            aria-pressed={rfpOpen}
            onClick={() => setRfpOpen(!rfpOpen)}
          >
            여러 구간 요청(RFP) 메일 읽기
          </button>
        )}
        {!existing && (
          <label className="flex items-center gap-2 text-[13px] text-sage-600">
            가상 사례
            <select
              aria-label="가상 RFP 사례로 시작"
              className="input h-11 w-64"
              value=""
              onChange={(event) => startFromSample(event.target.value)}
            >
              <option value="">가상 사례로 시작…</option>
              {RFP_SAMPLES.map((build) => {
                const sample = build(today);
                return (
                  <option key={sample.key} value={sample.key}>
                    {sample.title}
                  </option>
                );
              })}
            </select>
          </label>
        )}
        <button className="btn-secondary" onClick={() => navigate(-1)}>
          취소
        </button>
      </div>
      {rfpOpen && !existing && (
        <div className="mt-4">
          <RfpImportPanel
            today={today}
            customerNames={data.customers.map((customer) => customer.name)}
            onSave={saveRfp}
          />
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {!existing && (
            <section className="surface-card p-5">
              <h3 className="section-title">
                고객 요청 글로 자동 채우기{" "}
                <span className="sub-text font-normal">
                  (선택 · 아래 양식에 바로 입력해도 됩니다)
                </span>
              </h3>
              <textarea
                className="input mt-3 h-auto py-2"
                rows={4}
                aria-label="고객 요청 글"
                placeholder="메일이나 메신저로 받은 견적 요청 글을 붙여 넣으세요."
                value={requestText}
                onChange={(event) => setRequestText(event.target.value)}
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  className="btn-secondary"
                  disabled={!requestText.trim()}
                  onClick={autoFill}
                >
                  자동으로 채우기
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => setRequestText(REQUEST_EXAMPLE)}
                >
                  예시 글 넣기
                </button>
                <label className="ml-auto flex items-center gap-2 text-[13px] text-sage-600">
                  <input
                    type="checkbox"
                    checked={keepText}
                    onChange={(event) => setKeepText(event.target.checked)}
                  />
                  원문도 이 견적에 저장
                </label>
              </div>
              <p className="sub-text mt-2">
                글은 이 브라우저 안에서만 읽습니다. 서버나 AI로 보내지 않습니다.
                {keepText
                  ? " 원문 저장을 켜면 견적과 함께 내 계정의 서버 저장소에 저장됩니다."
                  : " 원문 저장을 끄면 글은 어디에도 남지 않습니다."}
              </p>

              {extraction && (
                <div role="status" className="mt-4 space-y-3 text-[13px]">
                  {extraction.found.length > 0 ? (
                    <p>
                      <b className="text-teal-800">
                        읽은 항목 {extraction.found.length}개
                      </b>{" "}
                      <span className="text-sage-600">
                        {extraction.found.join(" · ")}
                      </span>
                      <span className="text-sage-500">
                        {" "}
                        · 색이 칠해진 칸을 확인하고 고칠 수 있습니다.
                      </span>
                    </p>
                  ) : (
                    <p className="font-semibold text-orange-700">
                      글에서 견적 조건을 찾지 못했습니다. 아래 양식에 직접
                      입력해 주세요.
                    </p>
                  )}
                  {extraction.missing.length > 0 && (
                    <p>
                      <b className="text-orange-700">못 찾은 항목</b>{" "}
                      <span className="text-sage-600">
                        {extraction.missing.join(" · ")}
                      </span>
                    </p>
                  )}
                  {extraction.uncertain.length > 0 && (
                    <div className="rounded-lg border border-orange-200 bg-orange-50 p-3">
                      <p className="font-bold text-orange-800">
                        확인이 필요한 항목
                      </p>
                      <ul className="mt-1 space-y-1 text-sage-700">
                        {extraction.uncertain.map((item) => (
                          <li key={item.label}>
                            <b>{item.label}</b>: {item.reason}
                          </li>
                        ))}
                      </ul>
                      {!extraction.customer.exact &&
                        extraction.customer.candidates.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="font-semibold">고객사 고르기</span>
                            {extraction.customer.candidates.map((candidate) => (
                              <button
                                key={candidate.id}
                                className="chip"
                                aria-pressed={form.customerId === candidate.id}
                                onClick={() => pickCustomer(candidate.id)}
                              >
                                {candidate.name}
                              </button>
                            ))}
                            {extraction.customer.readName && (
                              <button
                                className="chip"
                                aria-pressed={
                                  newCustomer === extraction.customer.readName
                                }
                                onClick={() =>
                                  typeNewCustomer(
                                    extraction.customer.readName ?? "",
                                  )
                                }
                              >
                                새 고객사 "{extraction.customer.readName}"
                              </button>
                            )}
                          </div>
                        )}
                      {extraction.contractCandidates.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="font-semibold">약정기간 고르기</span>
                          {extraction.contractCandidates.map((months) => (
                            <button
                              key={months}
                              className="chip"
                              aria-pressed={form.contractMonths === months}
                              disabled={
                                !(
                                  CONTRACT_MONTHS as readonly number[]
                                ).includes(months)
                              }
                              onClick={() => update("contractMonths", months)}
                            >
                              {months}개월
                            </button>
                          ))}
                        </div>
                      )}
                      {extraction.looseAddresses.map((address) => (
                        <div
                          key={address}
                          className="mt-2 flex flex-wrap items-center gap-2"
                        >
                          <span className="font-semibold">찾은 주소</span>
                          <span>{address}</span>
                          <button
                            className="chip"
                            aria-pressed={form.parentAddress === address}
                            onClick={() =>
                              placeAddress(address, "parentAddress")
                            }
                          >
                            상위국에 넣기
                          </button>
                          <button
                            className="chip"
                            aria-pressed={form.childAddress === address}
                            onClick={() =>
                              placeAddress(address, "childAddress")
                            }
                          >
                            하위국에 넣기
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {extraction.customer.exact &&
                    extraction.customer.candidates.length > 0 && (
                      <p className="text-sage-600">
                        고객사는 <b>{extraction.customer.exact.name}</b>(으)로
                        골랐습니다. 비슷한 이름:{" "}
                        {extraction.customer.candidates
                          .map((candidate) => candidate.name)
                          .join(", ")}
                      </p>
                    )}
                  {conflicts.length > 0 && (
                    <div className="rounded-lg border border-line bg-sage-50 p-3">
                      <p className="font-bold">
                        직접 고친 값과 글의 내용이 다릅니다. 바꿀까요?
                      </p>
                      <ul className="mt-1 space-y-1.5">
                        {conflicts.map((conflict) => (
                          <li
                            key={conflict.key}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <span>
                              <b>{FIELD_LABELS[conflict.key]}</b>: 지금{" "}
                              {conflict.current} → 글에는 {conflict.next}
                            </span>
                            <button
                              className="chip h-8"
                              onClick={() => {
                                conflict.apply();
                                setConflicts(
                                  conflicts.filter((c) => c !== conflict),
                                );
                              }}
                            >
                              글의 값으로 바꾸기
                            </button>
                            <button
                              className="link"
                              onClick={() =>
                                setConflicts(
                                  conflicts.filter((c) => c !== conflict),
                                )
                              }
                            >
                              그대로 두기
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="surface-card p-5">
            <h3 className="section-title">1. 고객사·회선</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label>
                <span className="label">기존 고객사{required}</span>
                <select
                  aria-label="기존 고객사"
                  aria-invalid={Boolean(errors.customer)}
                  className={`input${mark("customerId")}`}
                  value={form.customerId}
                  onChange={(event) => pickCustomer(event.target.value)}
                >
                  <option value="">고객사를 고르세요</option>
                  {data.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">또는 새 고객사 이름</span>
                <input
                  aria-label="새 고객사 이름"
                  className={`input${mark("newCustomer")}`}
                  placeholder="목록에 없으면 여기에 입력"
                  value={newCustomer}
                  onChange={(event) => typeNewCustomer(event.target.value)}
                />
              </label>
              <div className="sm:col-span-2">{error("customer")}</div>
              <label>
                <span className="label">상품{required}</span>
                <select
                  aria-label="상품"
                  className={`input${mark("productType")}`}
                  value={form.productType}
                  onChange={(event) =>
                    update(
                      "productType",
                      event.target.value as Quote["productType"],
                    )
                  }
                >
                  {PRODUCT_TYPES.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">회선 규격{required}</span>
                <select
                  aria-label="회선 규격"
                  className={`input${mark("specification")}`}
                  value={form.specification}
                  onChange={(event) =>
                    update("specification", event.target.value)
                  }
                >
                  {[...new Set([...CIRCUIT_SPECS, form.specification])].map(
                    (v) => (
                      <option key={v}>{v}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                <span className="label">회선 수{required}</span>
                <input
                  aria-label="회선 수"
                  aria-invalid={Boolean(errors.circuitCount)}
                  className={`input text-right tabular-nums${mark("circuitCount")}`}
                  type="number"
                  min="1"
                  step="1"
                  value={form.circuitCount}
                  onChange={(event) =>
                    update("circuitCount", Number(event.target.value))
                  }
                />
                {error("circuitCount")}
              </label>
            </div>
          </section>

          <section className="surface-card p-5">
            <h3 className="section-title">2. 설치 구간·약정</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["parentAddress", "상위국 주소"],
                  ["childAddress", "하위국 주소"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  <span className="label">
                    {label}
                    {required}
                  </span>
                  <input
                    aria-label={label}
                    aria-invalid={Boolean(errors[key])}
                    className={`input${mark(key)}`}
                    list="known-sites"
                    value={form[key]}
                    onChange={(event) => update(key, event.target.value)}
                  />
                  {error(key)}
                </label>
              ))}
              <datalist id="known-sites">
                {(
                  data.customers.find((c) => c.id === form.customerId)?.sites ??
                  []
                ).map((site) => (
                  <option key={site} value={site} />
                ))}
              </datalist>
              <label>
                <span className="label">약정기간{required}</span>
                <select
                  aria-label="약정기간"
                  className={`input${mark("contractMonths")}`}
                  value={form.contractMonths}
                  onChange={(event) =>
                    update("contractMonths", Number(event.target.value))
                  }
                >
                  {[...new Set([...CONTRACT_MONTHS, form.contractMonths])]
                    .sort((a, b) => a - b)
                    .map((v) => (
                      <option key={v} value={v}>
                        {v}개월
                      </option>
                    ))}
                </select>
              </label>
            </div>
          </section>

          <section className="surface-card p-5">
            <h3 className="section-title">
              3. 금액{" "}
              <span className="sub-text font-normal">
                (나중에 넣어도 됩니다 · VAT 별도)
              </span>
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {(
                [
                  ["monthlyPrice", "회선당 월 회선료", "원 · 회선 1개 기준"],
                  ["monthlyCost", "회선당 월 원가", "원 · 회선 1개 임차료"],
                  ["investmentCost", "일회성 투자비", "원 · 견적 전체에 한 번"],
                ] as const
              ).map(([key, label, unit]) => (
                <label key={key}>
                  <span className="label">{label}</span>
                  <OptionalMoneyInput
                    aria-label={label}
                    value={amounts[key]}
                    onChange={(value) =>
                      setAmounts((current) => ({ ...current, [key]: value }))
                    }
                  />
                  <span className="sub-text mt-1 block">
                    {unit}
                    {key !== "investmentCost" &&
                      amounts[key] !== null &&
                      form.circuitCount > 1 &&
                      ` · ${form.circuitCount}회선 월 합계 ${won((amounts[key] ?? 0) * form.circuitCount)}`}
                  </span>
                </label>
              ))}
            </div>
            <p className="sub-text mt-3">
              빈칸은 아직 모르는 값이고, 0을 넣으면 0원입니다. 원가와 투자비는
              기술팀 회신 뒤에 넣어도 됩니다.
              {existingRequest?.status === "회신" &&
                existingRequest.result !== "불가" &&
                ` 지금 투자비는 기술팀 회신(${existingRequest.repliedAt ?? ""}) 값입니다.`}
            </p>
          </section>

          <section className="surface-card p-5">
            <label>
              <span className="label">
                메모 (사내용 · 견적서에 나가지 않음)
              </span>
              <textarea
                aria-label="메모"
                className="input h-auto py-2"
                rows={2}
                value={form.memo}
                onChange={(event) => update("memo", event.target.value)}
              />
            </label>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button onClick={save} disabled={saving} className="btn-primary">
              {saving ? "저장 중..." : existing ? "수정 저장" : "견적 저장"}
            </button>
            {Object.values(errors).some(Boolean) && (
              <p
                role="alert"
                className="text-[13px] font-semibold text-red-700"
              >
                빨간 글씨가 표시된 칸을 확인해 주세요.
              </p>
            )}
            {!existing && (
              <p className="sub-text">
                저장하면 기술팀 투자비 요청 글이 함께 만들어집니다.
              </p>
            )}
          </div>
        </div>
        <ProfitSummary
          amounts={amounts}
          circuitCount={form.circuitCount}
          contractMonths={form.contractMonths}
          targetMargin={data.targetMargin}
        />
      </div>
    </div>
  );
}
