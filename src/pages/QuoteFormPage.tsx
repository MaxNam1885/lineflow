import { useMemo, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
import {
  CONTRACT_MONTHS,
  PRODUCT_TYPES,
  CIRCUIT_SPECS,
  QUOTE_STATUSES,
  type Quote,
  type QuoteStatus,
} from "../types";
import { MoneyInput } from "../components/MoneyInput";
import { ProfitSummary } from "../components/ProfitSummary";
import { createTechRequest } from "../lib/techRequest";
import { changeQuoteStatus } from "../lib/quoteManagement";
import {
  REQUEST_EXAMPLE,
  fromExtractedFields,
  parseQuoteRequest,
  type ParsedRequest,
} from "../lib/requestParser";
import { requestAiExtraction } from "../lib/aiClient";

interface AutoFillResult {
  parsed: ParsedRequest;
  /** 찾았지만 선택 목록에 없어 채우지 못한 값 */
  notes: string[];
  /** AI 가 짚은, 고객에게 되물을 것 */
  questions: string[];
  byAi: boolean;
}

export function QuoteFormPage() {
  const { data, dispatch, today } = useApp();
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const existing = data.quotes.find((q) => q.id === id);
  const simulator = (location.state as { simulator?: Partial<Quote> } | null)
    ?.simulator;
  const initial = useMemo<Quote>(
    () => ({
      ...(existing ?? {
        id: crypto.randomUUID(),
        quoteNumber: `Q-${today.slice(0, 4)}-${String(data.quotes.filter((q) => q.quoteNumber.startsWith(`Q-${today.slice(0, 4)}`)).length + 1).padStart(3, "0")}`,
        customerId: data.customers[0]?.id ?? "",
        productType: "전용회선",
        parentAddress: "",
        childAddress: "",
        specification: "100M",
        circuitCount: 1,
        contractMonths: 36,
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
      }),
      ...(!existing && simulator ? simulator : {}),
    }),
    [existing, data, today, simulator],
  );
  const [form, setForm] = useState(initial);
  const [newCustomer, setNewCustomer] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestText, setRequestText] = useState("");
  const [autoFill, setAutoFill] = useState<AutoFillResult | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  // 자동으로 채운 입력란: 테두리로 표시한다.
  const [filledKeys, setFilledKeys] = useState<Set<string>>(new Set());
  const update = <K extends keyof Quote>(key: K, value: Quote[K]) =>
    setForm((v) => ({ ...v, [key]: value }));
  const mark = (key: string) =>
    filledKeys.has(key) ? " border-burgundy-400 bg-burgundy-50" : "";

  const save = (target: Quote = form, customerName: string = newCustomer) => {
    const next: Record<string, string> = {};
    if (!target.customerId && !customerName.trim())
      next.customer = "고객사를 선택하거나 새로 입력하세요.";
    if (!target.parentAddress) next.parentAddress = "상위국 주소는 필수입니다.";
    if (!target.childAddress) next.childAddress = "하위국 주소는 필수입니다.";
    if (target.circuitCount < 1)
      next.circuitCount = "회선 수는 1 이상이어야 합니다.";
    if (
      [target.monthlyPrice, target.monthlyCost, target.investmentCost].some(
        (v) => v < 0,
      )
    )
      next.money = "금액은 음수일 수 없습니다.";
    setErrors(next);
    if (Object.keys(next).length) return false;
    let customerId = target.customerId;
    let customer;
    if (customerName.trim()) {
      customerId = crypto.randomUUID();
      customer = {
        id: customerId,
        name: customerName.trim(),
        industry: "미분류",
        memo: "견적 등록 시 자동 추가",
        createdAt: today,
      };
    }
    let saved: Quote = { ...target, customerId, updatedAt: today };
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
    navigate(`/quotes/${target.id}`);
    return true;
  };

  /** 뽑은 조건을 양식에 채운다. alsoSave 이면 빠진 것이 없을 때 바로 저장한다. */
  const applyParsed = (
    parsed: ParsedRequest,
    alsoSave: boolean,
    ai?: { questions: string[] },
  ) => {
    const { fields } = parsed;
    const notes: string[] = [];
    // 찾았지만 선택 목록에 없어 채우지 못한 항목 이름
    const unfilled: string[] = [];
    const keys = new Set<string>();
    const nextForm: Quote = { ...form };
    let nextNewCustomer = newCustomer;

    if (fields.customerId) {
      nextForm.customerId = fields.customerId;
      nextNewCustomer = "";
      keys.add("customerId");
    } else if (fields.customerName) {
      nextForm.customerId = "";
      nextNewCustomer = fields.customerName;
      keys.add("newCustomer");
    }
    if (fields.productType) {
      nextForm.productType = fields.productType;
      keys.add("productType");
    }
    if (fields.specification) {
      if ((CIRCUIT_SPECS as readonly string[]).includes(fields.specification)) {
        nextForm.specification = fields.specification;
        keys.add("specification");
      } else {
        unfilled.push("회선 규격");
        notes.push(
          `회선 규격 ${fields.specification}은(는) 선택 목록에 없어 채우지 않았습니다.`,
        );
      }
    }
    if (fields.circuitCount) {
      nextForm.circuitCount = fields.circuitCount;
      keys.add("circuitCount");
    }
    if (fields.contractMonths) {
      if (
        (CONTRACT_MONTHS as readonly number[]).includes(fields.contractMonths)
      ) {
        nextForm.contractMonths = fields.contractMonths;
        keys.add("contractMonths");
      } else {
        unfilled.push("약정기간");
        notes.push(
          `약정 ${fields.contractMonths}개월은 선택 목록에 없어 채우지 않았습니다.`,
        );
      }
    }
    if (fields.parentAddress) {
      nextForm.parentAddress = fields.parentAddress;
      keys.add("parentAddress");
    }
    if (fields.childAddress) {
      nextForm.childAddress = fields.childAddress;
      keys.add("childAddress");
    }

    setForm(nextForm);
    setNewCustomer(nextNewCustomer);
    setFilledKeys(keys);
    setAutoFill({
      parsed: {
        ...parsed,
        found: parsed.found.filter((label) => !unfilled.includes(label)),
        missing: [...parsed.missing, ...unfilled],
      },
      notes,
      questions: ai?.questions ?? [],
      byAi: Boolean(ai),
    });
    // 빠진 것이 하나라도 있으면 저장하지 않고 사람이 확인하게 둔다.
    if (alsoSave && parsed.missing.length === 0 && notes.length === 0)
      save(nextForm, nextNewCustomer);
  };
  const applyRequest = (alsoSave: boolean) => {
    setAiError("");
    applyParsed(parseQuoteRequest(requestText, data.customers), alsoSave);
  };
  /** AI 로 읽는다. AI 가 채운 것은 사람이 확인한 뒤에 저장하므로 바로 저장하지 않는다. */
  const applyWithAi = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setAiError("");
    const result = await requestAiExtraction(
      window.fetch.bind(window),
      requestText,
    );
    setAiBusy(false);
    if (!result.ok) {
      setAiError(result.error);
      return;
    }
    applyParsed(fromExtractedFields(result.fields, data.customers), false, {
      questions: result.questions,
    });
  };

  const field = (label: string, key: keyof Quote, type = "text") => (
    <label>
      <span className="label">{label}</span>
      <input
        type={type}
        className={`input${mark(key)}`}
        value={String(form[key] ?? "")}
        onChange={(e) =>
          update(
            key,
            type === "number"
              ? Number(e.target.value)
              : (e.target.value as never),
          )
        }
      />
      {errors[key] && (
        <p className="mt-1 text-xs text-red-600">{errors[key]}</p>
      )}
    </label>
  );
  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="section-label">quotation form</p>
          <h3 className="mt-1 text-2xl font-bold">
            {existing ? "견적 수정" : "신규 견적 등록"}
          </h3>
        </div>
        <button className="btn-secondary" onClick={() => navigate(-1)}>
          취소
        </button>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {!existing && (
            <section className="surface-card border-l-4 border-l-signal p-6">
              <p className="section-label">auto fill</p>
              <h4 className="mt-1 font-bold">
                고객 요청 글 붙여 넣기 → 자동 입력
              </h4>
              <p className="mt-1 text-sm text-slate-600">
                메일이나 메신저로 받은 견적 요청을 그대로 붙여 넣으세요.
                고객사·상품·규격·회선 수·구간·약정을 찾아 아래 양식에 채웁니다.
              </p>
              <textarea
                className="input mt-3 h-auto py-2"
                rows={5}
                aria-label="고객 요청 글"
                placeholder="예: [가상넷솔루션] 서울 가상데이터센터 ~ 판교 샘플캠퍼스 전용회선 1G*2회선 견적 요청"
                value={requestText}
                onChange={(e) => setRequestText(e.target.value)}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="btn-primary"
                  disabled={!requestText.trim() || aiBusy}
                  onClick={applyWithAi}
                >
                  {aiBusy ? "AI가 읽는 중..." : "AI로 읽기"}
                </button>
                <button
                  className="btn-secondary"
                  disabled={!requestText.trim()}
                  onClick={() => applyRequest(true)}
                >
                  채우고 기술팀 요청까지 만들기
                </button>
                <button
                  className="btn-secondary"
                  disabled={!requestText.trim()}
                  onClick={() => applyRequest(false)}
                >
                  양식만 채우기
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => setRequestText(REQUEST_EXAMPLE)}
                >
                  예시 글 넣기
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                "AI로 읽기"는 풀어 쓴 문장도 읽습니다. 붙여 넣은 글이 AI 서버로
                전송되니 실제 고객 정보는 넣지 마세요. AI가 채운 값은 틀릴 수
                있어 바로 저장하지 않습니다.
              </p>
              {aiBusy && <div className="progress-indeterminate mt-3" />}
              {aiError && (
                <p
                  role="alert"
                  className="mt-3 text-sm font-semibold text-red-600"
                >
                  {aiError}
                </p>
              )}
              {autoFill && (
                <div role="status" className="page-enter mt-4 text-sm">
                  {autoFill.parsed.found.length > 0 ? (
                    <p className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-emerald-700">
                        자동으로 채운 항목 {autoFill.parsed.found.length}개
                      </span>
                      {autoFill.parsed.found.map((label) => (
                        <span
                          key={label}
                          className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700"
                        >
                          {label}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="font-semibold text-orange-700">
                      글에서 견적 조건을 찾지 못했습니다. 아래 양식에 직접
                      입력해 주세요.
                    </p>
                  )}
                  {autoFill.parsed.missing.length > 0 && (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-orange-700">
                        직접 확인할 항목
                      </span>
                      {autoFill.parsed.missing.map((label) => (
                        <span
                          key={label}
                          className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-700"
                        >
                          {label}
                        </span>
                      ))}
                    </p>
                  )}
                  {autoFill.notes.map((note) => (
                    <p key={note} className="mt-2 text-orange-700">
                      {note}
                    </p>
                  ))}
                  {autoFill.questions.length > 0 && (
                    <div className="notice mt-3">
                      <p className="font-semibold">고객에게 되물을 것</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">
                        {autoFill.questions.map((question) => (
                          <li key={question}>{question}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {autoFill.byAi && autoFill.parsed.found.length > 0 && (
                    <p className="mt-2 text-slate-600">
                      AI가 채웠습니다. 버건디 테두리 칸을 확인한 뒤 "견적
                      저장"을 누르면 기술팀 요청이 만들어집니다.
                    </p>
                  )}
                  {!autoFill.byAi &&
                    (autoFill.parsed.missing.length > 0 ||
                      autoFill.notes.length > 0) &&
                    autoFill.parsed.found.length > 0 && (
                      <p className="mt-2 text-slate-600">
                        빠진 항목이 있어 저장하지 않았습니다. 아래에서 확인한 뒤
                        "견적 저장"을 누르면 기술팀 요청이 만들어집니다.
                      </p>
                    )}
                </div>
              )}
            </section>
          )}
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h4 className="mb-4 font-bold">1. 고객사 및 회선 조건</h4>
            <div className="grid grid-cols-2 gap-4">
              <label>
                <span className="label">기존 고객사</span>
                <select
                  className={`input${mark("customerId")}`}
                  value={form.customerId}
                  onChange={(e) => update("customerId", e.target.value)}
                >
                  <option value="">선택하세요</option>
                  {data.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">새 고객사 입력</span>
                <input
                  className={`input${mark("newCustomer")}`}
                  placeholder="입력하면 고객사에 자동 추가"
                  value={newCustomer}
                  onChange={(e) => setNewCustomer(e.target.value)}
                />
              </label>
              <label>
                <span className="label">상품 유형</span>
                <select
                  className={`input${mark("productType")}`}
                  value={form.productType}
                  onChange={(e) =>
                    update(
                      "productType",
                      e.target.value as Quote["productType"],
                    )
                  }
                >
                  {PRODUCT_TYPES.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">회선 규격</span>
                <select
                  className={`input${mark("specification")}`}
                  value={form.specification}
                  onChange={(e) => update("specification", e.target.value)}
                >
                  {CIRCUIT_SPECS.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {field("상위국 주소", "parentAddress")}
              {field("하위국 주소", "childAddress")}
              <label>
                <span className="label">회선 수</span>
                <input
                  className={`input${mark("circuitCount")}`}
                  type="number"
                  min="1"
                  value={form.circuitCount}
                  onChange={(e) =>
                    update("circuitCount", Number(e.target.value))
                  }
                />
                {errors.circuitCount && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.circuitCount}
                  </p>
                )}
              </label>
              <label>
                <span className="label">약정기간</span>
                <select
                  className={`input${mark("contractMonths")}`}
                  value={form.contractMonths}
                  onChange={(e) =>
                    update("contractMonths", Number(e.target.value))
                  }
                >
                  {CONTRACT_MONTHS.map((v) => (
                    <option key={v} value={v}>
                      {v}개월
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {errors.customer && (
              <p className="mt-3 text-sm text-red-600">{errors.customer}</p>
            )}
          </section>
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h4 className="mb-4 font-bold">2. 기술팀 투자비 및 손익 조건</h4>
            <div className="grid grid-cols-3 gap-4">
              <label>
                <span className="label">회선당 월 회선료</span>
                <MoneyInput
                  value={form.monthlyPrice}
                  onChange={(v) => update("monthlyPrice", v)}
                />
              </label>
              <label>
                <span className="label">회선당 월 원가</span>
                <MoneyInput
                  value={form.monthlyCost}
                  onChange={(v) => update("monthlyCost", v)}
                />
              </label>
              <label>
                <span className="label">기술팀 투자비</span>
                <MoneyInput
                  value={form.investmentCost}
                  onChange={(v) => update("investmentCost", v)}
                />
              </label>
            </div>
            {errors.money && (
              <p className="mt-3 text-sm text-red-600">{errors.money}</p>
            )}
          </section>
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h4 className="mb-4 font-bold">3. 영업 추적</h4>
            <div className="grid grid-cols-3 gap-4">
              <label>
                <span className="label">상태</span>
                <select
                  className="input"
                  value={form.status}
                  onChange={(e) =>
                    update("status", e.target.value as QuoteStatus)
                  }
                >
                  {QUOTE_STATUSES.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {field("견적일", "quoteDate", "date")}
              {field("마지막 고객 접촉일", "lastContactDate", "date")}
              {field("다음 추적 예정일", "nextFollowUpDate", "date")}
            </div>
            <label className="mt-4 block">
              <span className="label">메모</span>
              <textarea
                className="input h-auto py-2"
                rows={3}
                value={form.memo}
                onChange={(e) => update("memo", e.target.value)}
              />
            </label>
          </section>
          <button onClick={() => save()} className="btn-primary">
            {existing ? "수정 저장" : "견적 저장"}
          </button>
        </div>
        <ProfitSummary
          input={{
            monthlyPrice: form.monthlyPrice,
            monthlyCost: form.monthlyCost,
            circuitCount: form.circuitCount,
            investmentCost: form.investmentCost,
            contractMonths: form.contractMonths,
            targetMargin: data.targetMargin,
          }}
          targetMargin={data.targetMargin}
        />
      </div>
    </div>
  );
}
