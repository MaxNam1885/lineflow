import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { MoneyInput } from "../components/MoneyInput";
import { ProfitSummary } from "../components/ProfitSummary";
export function ProfitSimulatorPage() {
  const { data } = useApp();
  const navigate = useNavigate();
  const [selected, setSelected] = useState("");
  const [input, setInput] = useState({
    monthlyPrice: 1000000,
    monthlyCost: 600000,
    circuitCount: 2,
    investmentCost: 5000000,
    contractMonths: 36,
  });
  const load = (id: string) => {
    setSelected(id);
    const q = data.quotes.find((q) => q.id === id);
    if (q)
      setInput({
        monthlyPrice: q.monthlyPrice,
        monthlyCost: q.monthlyCost,
        circuitCount: q.circuitCount,
        investmentCost: q.investmentCost,
        contractMonths: q.contractMonths,
      });
  };
  return (
    <div>
      <p className="section-label">profit simulator</p>
      <h3 className="mt-1 text-2xl font-bold">손익 계산 시뮬레이터</h3>
      <p className="mt-2 text-sm text-slate-500">
        저장하지 않고 조건을 바꿔 손익을 확인할 수 있습니다.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <label className="label">기존 견적 불러오기</label>
          <select
            className="input"
            value={selected}
            onChange={(e) => load(e.target.value)}
          >
            <option value="">선택하지 않음</option>
            {data.quotes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.quoteNumber}
              </option>
            ))}
          </select>
          <div className="mt-5 grid grid-cols-2 gap-4">
            {(["monthlyPrice", "monthlyCost", "investmentCost"] as const).map(
              (k) => (
                <label key={k}>
                  <span className="label">
                    {
                      {
                        monthlyPrice: "회선당 월 회선료",
                        monthlyCost: "회선당 월 원가",
                        investmentCost: "기술팀 투자비",
                      }[k]
                    }
                  </span>
                  <MoneyInput
                    value={input[k]}
                    onChange={(v) => setInput({ ...input, [k]: v })}
                  />
                </label>
              ),
            )}
            <label>
              <span className="label">회선 수</span>
              <input
                className="input"
                type="number"
                min="1"
                value={input.circuitCount}
                onChange={(e) =>
                  setInput({ ...input, circuitCount: Number(e.target.value) })
                }
              />
            </label>
            <label>
              <span className="label">약정기간</span>
              <input
                className="input"
                type="number"
                value={input.contractMonths}
                onChange={(e) =>
                  setInput({ ...input, contractMonths: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <button
            className="btn-primary mt-6"
            onClick={() =>
              navigate("/quotes/new", { state: { simulator: input } })
            }
          >
            이 조건으로 견적 등록 열기
          </button>
        </div>
        <ProfitSummary
          input={{ ...input, targetMargin: data.targetMargin }}
          targetMargin={data.targetMargin}
        />
      </div>
    </div>
  );
}
