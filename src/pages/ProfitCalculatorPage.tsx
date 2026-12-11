import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { MoneyInput, won } from "../components/MoneyInput";
import {
  INDIRECT_LABELS,
  LINE_TYPES,
  calculateProfitModel,
  type LineType,
  type ProfitModelInput,
  type ProfitModelResult,
  type ProfitRates,
} from "../lib/profitModel";
import { loadProfitRates, saveProfitRates } from "../lib/profitRates";
import { amountsOf } from "../lib/quoteCosts";

/** 한 화면에서 나란히 비교하는 약정기간(년) */
const TERMS = [1, 3, 5] as const;
type Term = (typeof TERMS)[number];

type Conditions = Omit<
  ProfitModelInput,
  "contractYears" | "annualLeaseCost"
> & {
  /** 회선임차료(월, 전체) */
  monthlyLease: number;
};

const percent = (rate: number) => `${(rate * 100).toFixed(1)}%`;

function paybackText(result: ProfitModelResult, term: Term) {
  if (result.totalInvestment <= 0) return "투자비 없음 (0원)";
  if (result.paybackMonths === null) return "회수 불가";
  const months = result.paybackMonths;
  const over = months > term * 12 ? " · 약정 내 회수 불가" : "";
  return `${months}개월|${(months / 12).toFixed(1)}년${over}`;
}

export function ProfitCalculatorPage() {
  const { data } = useApp();
  const navigate = useNavigate();
  const [selected, setSelected] = useState("");
  const [focus, setFocus] = useState<Term>(3);
  const [loadedNote, setLoadedNote] = useState("");
  const [input, setInput] = useState<Conditions>({
    monthlyFee: 1_500_000,
    circuitCount: 2,
    lineInvestment: 30_000_000,
    equipmentInvestment: 6_000_000,
    lineType: "포설",
    monthlyLease: 200_000,
    newBuildKm: 0,
    poleCount: 0,
    annualInterconnect: 0,
    annualCommission: 0,
    annualOther: 0,
  });
  const [rates, setRates] = useState<ProfitRates>(() =>
    loadProfitRates(window.localStorage),
  );
  useEffect(() => saveProfitRates(window.localStorage, rates), [rates]);
  const set = <K extends keyof Conditions>(key: K, value: Conditions[K]) =>
    setInput((current) => ({ ...current, [key]: value }));

  const load = (id: string) => {
    setSelected(id);
    const q = data.quotes.find((quote) => quote.id === id);
    if (!q) return;
    const request = (data.techRequests ?? []).find(
      (item) => item.quoteId === q.id,
    );
    // 견적에서 아직 비어 있는 금액은 0으로 가져온다. 무엇이 비었는지 아래에 알려 준다.
    const amounts = amountsOf(q, request);
    setLoadedNote(
      (["monthlyPrice", "monthlyCost", "investmentCost"] as const)
        .filter((key) => amounts[key] === null)
        .map(
          (key) =>
            ({
              monthlyPrice: "월 이용료",
              monthlyCost: "월 원가",
              investmentCost: "투자비",
            })[key],
        )
        .join(", "),
    );
    const parts = request?.investmentBreakdown;
    const investment = amounts.investmentCost ?? 0;
    const useParts =
      parts && parts.transmission + parts.ip + parts.line === investment;
    setInput((current) => ({
      ...current,
      monthlyFee: amounts.monthlyPrice ?? 0,
      circuitCount: q.circuitCount,
      // 기술팀이 나눠 준 금액이 있으면 선로는 선로 투자비로, 전송·IP 는 장비 투자비로 넣는다.
      lineInvestment: useParts ? parts.line : investment,
      equipmentInvestment: useParts ? parts.transmission + parts.ip : 0,
      lineType: request?.lineType ?? current.lineType,
      // 견적의 월 원가는 회선 1개 기준이라 회선 수를 곱해 전체 월 합계로 넣는다.
      monthlyLease: (amounts.monthlyCost ?? 0) * q.circuitCount,
    }));
    const years = Math.round(q.contractMonths / 12);
    if ((TERMS as readonly number[]).includes(years)) setFocus(years as Term);
  };

  const results = useMemo(() => {
    if (!Number.isInteger(input.circuitCount) || input.circuitCount < 1)
      return null;
    const { monthlyLease, ...rest } = input;
    return TERMS.map((term) => ({
      term,
      result: calculateProfitModel(
        { ...rest, annualLeaseCost: monthlyLease * 12, contractYears: term },
        rates,
      ),
    }));
  }, [input, rates]);
  const focused = results?.find((entry) => entry.term === focus)?.result;
  const largest = focused
    ? Math.max(1, ...focused.years.map((year) => Math.abs(year.cumulative)))
    : 1;

  const rows: Array<{
    label: string;
    note?: string;
    strong?: boolean;
    value: (result: ProfitModelResult, term: Term) => string;
    negative?: (result: ProfitModelResult) => boolean;
  }> = [
    { label: "매출", value: (r) => won(Math.round(r.contract.revenue)) },
    {
      label: "직접비",
      note: "감가상각·임차료·철거비 등",
      value: (r) => won(Math.round(r.contract.directCost)),
    },
    {
      label: "공헌이익1",
      note: "매출 − 직접비",
      strong: true,
      value: (r) =>
        `${won(Math.round(r.contract.contribution1))}|${percent(r.contract.contribution1Rate)}`,
      negative: (r) => r.contract.contribution1 < 0,
    },
    {
      label: "간접비",
      note: "매출 대비 배부",
      value: (r) => won(Math.round(r.contract.indirectCost)),
    },
    {
      label: "공헌이익2",
      note: "공헌이익1 − 간접비",
      strong: true,
      value: (r) =>
        `${won(Math.round(r.contract.contribution2))}|${percent(r.contract.contribution2Rate)}`,
      negative: (r) => r.contract.contribution2 < 0,
    },
    {
      label: "지급이자",
      value: (r) => won(Math.round(r.contract.interest)),
    },
    {
      label: "투자수익",
      note: "공헌이익2 − 지급이자",
      strong: true,
      value: (r) =>
        `${won(Math.round(r.contract.investmentProfit))}|${percent(r.contract.investmentProfitRate)}`,
      negative: (r) => r.contract.investmentProfit < 0,
    },
    {
      label: "투자회수기간",
      strong: true,
      value: paybackText,
      negative: (r) => r.totalInvestment > 0 && r.paybackMonths === null,
    },
  ];

  const moneyField = (
    label: string,
    key:
      | "monthlyFee"
      | "lineInvestment"
      | "equipmentInvestment"
      | "monthlyLease"
      | "annualInterconnect"
      | "annualCommission"
      | "annualOther",
  ) => (
    <label>
      <span className="label">{label}</span>
      <MoneyInput value={input[key]} onChange={(v) => set(key, v)} />
    </label>
  );
  const numberField = (
    label: string,
    key: "circuitCount" | "newBuildKm" | "poleCount",
    step = "1",
  ) => (
    <label>
      <span className="label">{label}</span>
      <input
        className="input text-right tabular-nums"
        type="number"
        min={key === "circuitCount" ? "1" : "0"}
        step={step}
        value={input[key]}
        onChange={(e) => set(key, Number(e.target.value))}
      />
    </label>
  );

  return (
    <div>
      <p className="section-label">profit calculator</p>
      <h3 className="mt-1 text-2xl font-bold">수익률 계산기</h3>
      <p className="mt-2 text-sm text-slate-500">
        조건을 한 번 넣으면 약정 1년·3년·5년의 공헌이익, 투자수익,
        투자회수기간을 나란히 비교합니다. 저장하지 않고 바꿔 볼 수 있습니다.
      </p>
      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="space-y-5">
          <section className="surface-card p-6">
            <h4 className="mb-4 font-bold">1. 회선 조건</h4>
            <label className="label" htmlFor="profit-load-quote">
              기존 견적 불러오기
            </label>
            <select
              id="profit-load-quote"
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
            {loadedNote && (
              <p className="mt-2 text-xs font-semibold text-orange-700">
                이 견적은 {loadedNote}이(가) 비어 있어 0으로 가져왔습니다.
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-4">
              {moneyField("회선당 월 이용료", "monthlyFee")}
              {numberField("회선 수", "circuitCount")}
            </div>
          </section>
          <section className="surface-card p-6">
            <h4 className="mb-4 font-bold">2. 투자비와 비용</h4>
            <div className="grid grid-cols-2 gap-4">
              {moneyField("선로 투자비 (일회성)", "lineInvestment")}
              {moneyField("장비 투자비 (일회성)", "equipmentInvestment")}
              <label>
                <span className="label">선로구분</span>
                <select
                  className="input"
                  value={input.lineType}
                  onChange={(e) => set("lineType", e.target.value as LineType)}
                >
                  {LINE_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              {moneyField("회선임차료 (월, 전체 회선 합계)", "monthlyLease")}
              {numberField("신규 구축 거리 (km)", "newBuildKm", "0.1")}
              {numberField("전주 본수", "poleCount")}
              {moneyField("연동비 (연)", "annualInterconnect")}
              {moneyField("판매수수료 (연)", "annualCommission")}
              {moneyField("기타 비용 (연)", "annualOther")}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              철거비는 포설·가공일 때만, 약정 마지막 해에 한 번 들어갑니다.
            </p>
          </section>
          <details className="surface-card p-6">
            <summary className="cursor-pointer font-bold">
              회사 기준값 (배부율·단가)
            </summary>
            <p className="notice mt-3">
              처음 값은 임의로 넣은 것입니다. 실제 기준으로 바꿔 쓰세요. 이 값은
              이 브라우저에만 저장하고 서버로 보내지 않습니다.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {INDIRECT_LABELS.map((label, index) => (
                <label key={label}>
                  <span className="label">{label} (%)</span>
                  <input
                    className="input text-right tabular-nums"
                    type="number"
                    min="0"
                    step="0.1"
                    value={Number(
                      (rates.indirectRates[index] * 100).toFixed(4),
                    )}
                    onChange={(e) =>
                      setRates({
                        ...rates,
                        indirectRates: rates.indirectRates.map((rate, i) =>
                          i === index
                            ? Math.max(0, Number(e.target.value)) / 100
                            : rate,
                        ),
                      })
                    }
                  />
                </label>
              ))}
              <label>
                <span className="label">지급이자율 (%)</span>
                <input
                  className="input text-right tabular-nums"
                  type="number"
                  min="0"
                  step="0.1"
                  value={Number((rates.interestRate * 100).toFixed(4))}
                  onChange={(e) =>
                    setRates({
                      ...rates,
                      interestRate: Math.max(0, Number(e.target.value)) / 100,
                    })
                  }
                />
              </label>
              {(
                [
                  ["지장이설비 (km당, 연)", "obstaclePerKm"],
                  ["철거비 (회선당)", "removalPerCircuit"],
                  ["전주사용료 (본당, 연)", "polePerUnit"],
                ] as const
              ).map(([label, key]) => (
                <label key={key}>
                  <span className="label">{label}</span>
                  <MoneyInput
                    value={rates[key]}
                    onChange={(v) => setRates({ ...rates, [key]: v })}
                  />
                </label>
              ))}
            </div>
          </details>
        </div>

        <div className="space-y-5">
          <section className="surface-card overflow-x-auto p-6">
            <p className="section-label">약정기간 비교</p>
            <h4 className="mt-1 font-bold">약정기간 합계</h4>
            {results ? (
              <table className="data-table mt-4 min-w-[540px] [&_td]:px-3 [&_th]:px-3">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">구분</th>
                    {TERMS.map((term) => (
                      <th key={term} className="text-right">
                        <button
                          className={`rounded-md px-2 py-1 ${focus === term ? "bg-signal text-white" : "hover:bg-white"}`}
                          aria-pressed={focus === term}
                          onClick={() => setFocus(term)}
                        >
                          약정 {term}년
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <td className="whitespace-nowrap">
                        <span className={row.strong ? "font-bold" : ""}>
                          {row.label}
                        </span>
                        {row.note && (
                          <span className="block text-[11px] text-slate-500">
                            {row.note}
                          </span>
                        )}
                      </td>
                      {results.map(({ term, result }) => (
                        <td
                          key={term}
                          className={`whitespace-nowrap text-right ${row.strong ? "font-bold" : ""} ${row.negative?.(result) ? "text-red-600" : ""} ${focus === term ? "bg-burgundy-50/60" : ""}`}
                        >
                          {row.value(result, term).split("|")[0]}
                          {row.value(result, term).includes("|") && (
                            <span className="block text-[11px] font-semibold opacity-80">
                              {row.value(result, term).split("|")[1]}
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-4 text-sm text-red-600">
                회선 수는 1 이상의 정수로 입력해 주세요.
              </p>
            )}
          </section>
          {focused && (
            <section className="surface-card p-6">
              <p className="section-label">누적수지</p>
              <h4 className="mt-1 font-bold">
                약정 {focus}년 · 연도별 누적수지
              </h4>
              <p className="mt-1 text-xs text-slate-500">
                투자비만큼 마이너스에서 시작해, 해마다 현금흐름을 더합니다.
                약정이 끝난 뒤는 같은 조건으로 계속 쓴다고 보고 계산합니다.
              </p>
              <div className="mt-4 space-y-1.5">
                {focused.years.map((year) => (
                  <div
                    key={`${focus}-${year.year}`}
                    className="grid grid-cols-[3.5rem_1fr_9rem] items-center gap-2 text-xs"
                  >
                    <span
                      className={
                        year.year <= focus
                          ? "font-bold text-navy"
                          : "text-slate-400"
                      }
                    >
                      {year.year}년차
                    </span>
                    <div className="share-track h-2.5">
                      <div
                        className={`share-fill ${year.cumulative < 0 ? "is-negative" : ""}`}
                        style={{
                          width: `${Math.max(1, (Math.abs(year.cumulative) / largest) * 100)}%`,
                        }}
                      />
                    </div>
                    <span
                      className={`text-right tabular-nums ${year.cumulative < 0 ? "text-red-600" : "text-slate-700"}`}
                    >
                      {won(Math.round(year.cumulative))}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
          <button
            className="btn-primary"
            onClick={() =>
              navigate("/quotes/new", {
                state: {
                  simulator: {
                    monthlyPrice: input.monthlyFee,
                    monthlyCost: Math.round(
                      input.monthlyLease / Math.max(1, input.circuitCount),
                    ),
                    circuitCount: input.circuitCount,
                    investmentCost:
                      input.lineInvestment + input.equipmentInvestment,
                    contractMonths: focus * 12,
                  },
                },
              })
            }
          >
            약정 {focus}년 조건으로 견적 등록 열기
          </button>
        </div>
      </div>
    </div>
  );
}
