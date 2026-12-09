import { useNavigate, useParams } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { getContractStatus } from "../lib/date";
import { won } from "../components/MoneyInput";

export function CustomerDetailPage() {
  const { id } = useParams();
  const { data, today } = useApp();
  const navigate = useNavigate();
  const customer = data.customers.find((item) => item.id === id);
  if (!customer) return <p>고객사를 찾을 수 없습니다.</p>;
  const circuits = data.circuits.filter((item) => item.customerId === id);
  const quotes = data.quotes.filter((item) => item.customerId === id);
  const active = circuits.filter((item) => item.status === "사용중");
  const total = active.reduce((sum, item) => sum + item.monthlyPrice, 0);
  const closest = active
    .filter((item) => item.contractEndDate)
    .sort((a, b) => a.contractEndDate.localeCompare(b.contractEndDate))[0];
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">customer account</p>
          <h3 className="mt-1 text-2xl font-bold">{customer.name}</h3>
          <p className="mt-1 text-sm text-slate-500">{customer.industry}</p>
        </div>
        <button className="btn-secondary" onClick={() => navigate("/circuits")}>
          회선 목록
        </button>
      </div>
      <section className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-slate-500">사용 중 회선</p>
          <p className="mt-2 font-serif text-3xl font-bold">
            {active.length}회선
          </p>
        </div>
        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-slate-500">월 회선료 합계</p>
          <p className="mt-2 text-2xl font-bold">{won(total)}</p>
        </div>
        <div className="rounded-lg border bg-white p-5">
          <p className="text-sm text-slate-500">가장 가까운 만료일</p>
          <p className="mt-2 text-xl font-bold">
            {closest?.contractEndDate || "약정 정보 없음"}
          </p>
        </div>
      </section>
      <section className="rounded-lg border bg-white p-5">
        <h4 className="font-bold">회선</h4>
        <table className="mt-4 w-full text-sm">
          <thead className="border-b text-left text-xs text-slate-500">
            <tr>
              <th className="pb-2">회선번호</th>
              <th>상품·규격</th>
              <th>약정 종료</th>
              <th>상태</th>
              <th className="text-right">월 회선료</th>
            </tr>
          </thead>
          <tbody>
            {circuits.map((item) => (
              <tr className="border-b" key={item.id}>
                <td className="py-3">
                  <button
                    className="font-medium text-blue-600"
                    onClick={() => navigate(`/circuits/${item.id}`)}
                  >
                    {item.circuitNumber}
                  </button>
                </td>
                <td>
                  {item.productType} · {item.specification}
                </td>
                <td>{item.contractEndDate || "-"}</td>
                <td>
                  {
                    getContractStatus(item.contractEndDate, today, item.status)
                      .label
                  }
                </td>
                <td className="text-right">{won(item.monthlyPrice)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="rounded-lg border bg-white p-5">
        <h4 className="font-bold">견적</h4>
        <table className="mt-4 w-full text-sm">
          <thead className="border-b text-left text-xs text-slate-500">
            <tr>
              <th className="pb-2">견적번호</th>
              <th>상품·규격</th>
              <th>상태</th>
              <th>다음 추적일</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((item) => (
              <tr className="border-b" key={item.id}>
                <td className="py-3">
                  <button
                    className="font-medium text-blue-600"
                    onClick={() => navigate(`/quotes/${item.id}`)}
                  >
                    {item.quoteNumber}
                  </button>
                </td>
                <td>
                  {item.productType} · {item.specification}
                </td>
                <td>{item.status}</td>
                <td>{item.nextFollowUpDate || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
