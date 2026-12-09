import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { createRenewalQuote } from "../lib/workflows";
import { won } from "../components/MoneyInput";
import { type RenewalStatus } from "../types";
import { completeRenewal } from "../lib/contractManagement";
export function CircuitDetailPage() {
  const { id } = useParams();
  const { data, today, dispatch } = useApp();
  const navigate = useNavigate();
  const c = data.circuits.find((x) => x.id === id);
  if (!c) return <p>회선을 찾을 수 없습니다.</p>;
  const customer = data.customers.find((x) => x.id === c.customerId);
  const quote = data.quotes.find((x) => x.id === c.linkedQuoteId);
  const status = getContractStatus(c.contractEndDate, today, c.status);
  const renewable =
    c.status === "사용중" &&
    (status.label === "30일 이내" || status.label === "90일 이내");
  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="section-label">{c.circuitNumber}</p>
          <h3 className="mt-1 text-2xl font-bold">
            {customer?.name} 회선 상세
          </h3>
        </div>
        <div className="flex gap-2">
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
                dispatch({
                  type: "upsertCircuit",
                  circuit: completeRenewal(c, start, end, months, today),
                });
              }}
            >
              새 약정 반영
            </button>
          )}
          {renewable && (
            <button
              className="btn-primary"
              onClick={() => {
                const quote = createRenewalQuote(
                  c,
                  `Q-${today.slice(0, 4)}-${String(data.quotes.length + 1).padStart(3, "0")}`,
                  today,
                );
                dispatch({ type: "upsertQuote", quote });
                navigate(`/quotes/${quote.id}`);
              }}
            >
              재약정 견적 생성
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
      <div className="max-w-3xl rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <dl className="grid grid-cols-2 gap-5 text-sm">
          {[
            ["고객사", customer?.name ?? "-"],
            ["상품·규격", `${c.productType} · ${c.specification}`],
            ["상위국", c.parentAddress],
            ["하위국", c.childAddress],
            ["월 회선료", won(c.monthlyPrice)],
            [
              "월 원가",
              c.monthlyCost === undefined ? "미입력" : won(c.monthlyCost),
            ],
            ["약정 시작일", c.contractStartDate || "-"],
            ["약정 종료일", c.contractEndDate || "-"],
            ["약정 상태", status.label],
            ["연결 견적", quote?.quoteNumber ?? "-"],
            ["담당자", c.manager || "미지정"],
            ["재약정 진행", c.renewalStatus || "미착수"],
            ["다음 활동 예정", c.nextActivityDate || "-"],
            ["메모", c.memo || "-"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-slate-400">{k}</dt>
              <dd className="mt-1 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 border-t pt-5">
          <h4 className="font-bold">재약정 진행 관리</h4>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label>
              <span className="label">진행 상태</span>
              <select
                className="input"
                value={c.renewalStatus ?? "미착수"}
                onChange={(event) =>
                  dispatch({
                    type: "upsertCircuit",
                    circuit: {
                      ...c,
                      renewalStatus: event.target.value as RenewalStatus,
                    },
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
                  dispatch({
                    type: "upsertCircuit",
                    circuit: { ...c, nextActivityDate: event.target.value },
                  })
                }
              />
            </label>
            <label className="col-span-2">
              <span className="label">협상 메모</span>
              <textarea
                className="input"
                defaultValue={c.renewalMemo ?? ""}
                onBlur={(event) =>
                  dispatch({
                    type: "upsertCircuit",
                    circuit: { ...c, renewalMemo: event.target.value },
                  })
                }
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
