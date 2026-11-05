import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { CIRCUIT_SPECS, PRODUCT_TYPES, type Circuit } from "../types";
export function CircuitFormPage() {
  const { data, dispatch, today } = useApp();
  const { id } = useParams();
  const navigate = useNavigate();
  const existing = data.circuits.find((c) => c.id === id);
  const initial = useMemo<Circuit>(
    () =>
      existing ?? {
        id: crypto.randomUUID(),
        circuitNumber: `L-${today.slice(0, 4)}-${String(data.circuits.length + 1).padStart(3, "0")}`,
        customerId: data.customers[0]?.id ?? "",
        productType: "전용회선",
        specification: "100M",
        parentAddress: "",
        childAddress: "",
        monthlyPrice: 0,
        contractStartDate: today,
        contractEndDate: "",
        status: "사용중",
        memo: "",
      },
    [existing, data, today],
  );
  const [form, setForm] = useState(initial);
  const update = <K extends keyof Circuit>(k: K, v: Circuit[K]) =>
    setForm((x) => ({ ...x, [k]: v }));
  const save = () => {
    if (!form.customerId || !form.parentAddress || !form.childAddress)
      return window.alert("고객사와 상위국·하위국 주소를 입력하세요.");
    dispatch({ type: "upsertCircuit", circuit: form });
    navigate(`/circuits/${form.id}`);
  };
  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="section-label">circuit form</p>
          <h3 className="mt-1 text-2xl font-bold">
            {existing ? "회선 수정" : "회선 등록"}
          </h3>
        </div>
        <button className="btn-secondary" onClick={() => navigate(-1)}>
          취소
        </button>
      </div>
      <div className="max-w-3xl rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid grid-cols-2 gap-4">
          <label>
            <span className="label">고객사</span>
            <select
              className="input"
              value={form.customerId}
              onChange={(e) => update("customerId", e.target.value)}
            >
              <option value="">선택</option>
              {data.customers.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">회선번호</span>
            <input
              className="input"
              value={form.circuitNumber}
              onChange={(e) => update("circuitNumber", e.target.value)}
            />
          </label>
          <label>
            <span className="label">상품</span>
            <select
              className="input"
              value={form.productType}
              onChange={(e) =>
                update("productType", e.target.value as Circuit["productType"])
              }
            >
              {PRODUCT_TYPES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">규격</span>
            <select
              className="input"
              value={form.specification}
              onChange={(e) => update("specification", e.target.value)}
            >
              {CIRCUIT_SPECS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {(["parentAddress", "childAddress"] as const).map((k) => (
            <label key={k}>
              <span className="label">
                {k === "parentAddress" ? "상위국 주소" : "하위국 주소"}
              </span>
              <input
                className="input"
                value={form[k]}
                onChange={(e) => update(k, e.target.value)}
              />
            </label>
          ))}
          <label>
            <span className="label">월 회선료</span>
            <input
              className="input"
              type="number"
              min="0"
              value={form.monthlyPrice}
              onChange={(e) => update("monthlyPrice", Number(e.target.value))}
            />
          </label>
          <label>
            <span className="label">약정 시작일</span>
            <input
              className="input"
              type="date"
              value={form.contractStartDate}
              onChange={(e) => update("contractStartDate", e.target.value)}
            />
          </label>
          <label>
            <span className="label">약정 종료일</span>
            <input
              className="input"
              type="date"
              value={form.contractEndDate}
              onChange={(e) => update("contractEndDate", e.target.value)}
            />
          </label>
          <label>
            <span className="label">상태</span>
            <select
              className="input"
              value={form.status}
              onChange={(e) =>
                update("status", e.target.value as Circuit["status"])
              }
            >
              <option>사용중</option>
              <option>해지</option>
            </select>
          </label>
          <label className="col-span-2">
            <span className="label">메모</span>
            <textarea
              className="input"
              value={form.memo}
              onChange={(e) => update("memo", e.target.value)}
            />
          </label>
        </div>
        <button className="btn-primary mt-6" onClick={save}>
          저장
        </button>
      </div>
    </div>
  );
}
