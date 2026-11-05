import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { won } from "../components/MoneyInput";
export function CircuitDetailPage() {
  const { id } = useParams();
  const { data, today } = useApp();
  const navigate = useNavigate();
  const c = data.circuits.find((x) => x.id === id);
  if (!c) return <p>회선을 찾을 수 없습니다.</p>;
  const customer = data.customers.find((x) => x.id === c.customerId);
  const quote = data.quotes.find((x) => x.id === c.linkedQuoteId);
  const status = getContractStatus(c.contractEndDate, today, c.status);
  return (
    <div>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <p className="section-label">{c.circuitNumber}</p>
          <h3 className="mt-1 text-2xl font-bold">
            {customer?.name} 회선 상세
          </h3>
        </div>
        <button
          className="btn-secondary"
          onClick={() => navigate(`/circuits/${c.id}/edit`)}
        >
          수정
        </button>
      </div>
      <div className="max-w-3xl rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <dl className="grid grid-cols-2 gap-5 text-sm">
          {[
            ["고객사", customer?.name ?? "-"],
            ["상품·규격", `${c.productType} · ${c.specification}`],
            ["상위국", c.parentAddress],
            ["하위국", c.childAddress],
            ["월 회선료", won(c.monthlyPrice)],
            ["약정 시작일", c.contractStartDate || "-"],
            ["약정 종료일", c.contractEndDate || "-"],
            ["약정 상태", status.label],
            ["연결 견적", quote?.quoteNumber ?? "-"],
            ["메모", c.memo || "-"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-slate-400">{k}</dt>
              <dd className="mt-1 font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
