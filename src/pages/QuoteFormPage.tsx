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
  const update = <K extends keyof Quote>(key: K, value: Quote[K]) =>
    setForm((v) => ({ ...v, [key]: value }));
  const save = () => {
    const next: Record<string, string> = {};
    if (!form.customerId && !newCustomer.trim())
      next.customer = "고객사를 선택하거나 새로 입력하세요.";
    if (!form.parentAddress) next.parentAddress = "상위국 주소는 필수입니다.";
    if (!form.childAddress) next.childAddress = "하위국 주소는 필수입니다.";
    if (form.circuitCount < 1)
      next.circuitCount = "회선 수는 1 이상이어야 합니다.";
    if (
      [form.monthlyPrice, form.monthlyCost, form.investmentCost].some(
        (v) => v < 0,
      )
    )
      next.money = "금액은 음수일 수 없습니다.";
    setErrors(next);
    if (Object.keys(next).length) return;
    let customerId = form.customerId;
    let customer;
    if (newCustomer.trim()) {
      customerId = crypto.randomUUID();
      customer = {
        id: customerId,
        name: newCustomer.trim(),
        industry: "미분류",
        memo: "견적 등록 시 자동 추가",
        createdAt: today,
      };
    }
    let saved: Quote = { ...form, customerId, updatedAt: today };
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
    navigate(`/quotes/${form.id}`);
  };
  const field = (label: string, key: keyof Quote, type = "text") => (
    <label>
      <span className="label">{label}</span>
      <input
        type={type}
        className="input"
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
      <div className="grid grid-cols-[1fr_360px] gap-6">
        <div className="space-y-5">
          <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <h4 className="mb-4 font-bold">1. 고객사 및 회선 조건</h4>
            <div className="grid grid-cols-2 gap-4">
              <label>
                <span className="label">기존 고객사</span>
                <select
                  className="input"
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
                  className="input"
                  placeholder="입력하면 고객사에 자동 추가"
                  value={newCustomer}
                  onChange={(e) => setNewCustomer(e.target.value)}
                />
              </label>
              <label>
                <span className="label">상품 유형</span>
                <select
                  className="input"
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
                  className="input"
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
                  className="input"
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
                  className="input"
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
                className="input"
                rows={3}
                value={form.memo}
                onChange={(e) => update("memo", e.target.value)}
              />
            </label>
          </section>
          <button onClick={save} className="btn-primary">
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
