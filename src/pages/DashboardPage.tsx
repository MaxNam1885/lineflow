import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { IN_PROGRESS_STATUSES } from "../types";
import { getContractStatus, isOverdueFollowUp } from "../lib/date";
import { Badge } from "../components/Badge";
import { won } from "../components/MoneyInput";
import { CountUp } from "../components/CountUp";
import { listTechRequests } from "../lib/techRequest";
import { useLoadedRevenue } from "../lib/revenueStore";
export function DashboardPage() {
  const { data, today } = useApp();
  const navigate = useNavigate();
  const loadedRevenue = useLoadedRevenue();
  const techCounts = listTechRequests(
    data.techRequests ?? [],
    data.quotes,
    data.customers,
    today,
  ).counts;
  const activeQuotes = data.quotes.filter((q) =>
    IN_PROGRESS_STATUSES.includes(q.status),
  );
  const overdue = activeQuotes.filter((q) =>
    isOverdueFollowUp(q.status, q.nextFollowUpDate, today),
  );
  const circuits = data.circuits.filter((c) => c.status === "사용중");
  const expiring = circuits.filter((c) => {
    const s = getContractStatus(c.contractEndDate, today, c.status);
    return s.label === "30일 이내" || s.label === "90일 이내";
  });
  const uncontracted = circuits.filter(
    (c) =>
      getContractStatus(c.contractEndDate, today, c.status).label === "무약정",
  );
  const customer = (id: string) =>
    data.customers.find((c) => c.id === id)?.name ?? "알 수 없음";
  const quoteCounts = data.quotes.reduce<Record<string, number>>(
    (acc, q) => ({ ...acc, [q.status]: (acc[q.status] ?? 0) + 1 }),
    {},
  );
  const cards = [
    {
      label: "진행 중 견적",
      count: activeQuotes.length,
      unit: "건",
      sub: `예상 총매출 ${won(activeQuotes.reduce((sum, q) => sum + q.monthlyPrice * q.circuitCount * q.contractMonths, 0))}`,
      action: () => navigate("/quotes?quick=active"),
    },
    {
      label: "추적 지연 견적",
      count: overdue.length,
      unit: "건",
      sub: "다음 추적 예정일이 지난 견적",
      action: () => navigate("/quotes?quick=overdue"),
    },
    {
      label: "90일 이내 약정 만료",
      count: expiring.length,
      unit: "회선",
      sub: `월 회선료 ${won(expiring.reduce((sum, c) => sum + c.monthlyPrice, 0))}`,
      action: () =>
        document
          .getElementById("circuit-risk")
          ?.scrollIntoView({ behavior: "smooth" }),
    },
    {
      label: "무약정 회선",
      count: uncontracted.length,
      unit: "회선",
      sub: `월 회선료 ${won(uncontracted.reduce((sum, c) => sum + c.monthlyPrice, 0))}`,
      action: () =>
        document
          .getElementById("circuit-risk")
          ?.scrollIntoView({ behavior: "smooth" }),
    },
  ];
  const coreAreas = [
    {
      number: "01",
      title: "견적 요청 → 기술팀 전달",
      description:
        "견적 요청을 저장하면 투자비 요청이 자동으로 만들어지고, 회신 투자비가 손익에 반영됩니다.",
      menus: "견적 관리 · 기술팀 요청 현황 · 손익 계산",
      value: `회신 대기 ${techCounts.waiting}건 · 지연 ${techCounts.overdue}건`,
      action: () => navigate("/tech-requests"),
    },
    {
      number: "02",
      title: "계약관리",
      description:
        "수주한 견적을 회선으로 전환하고 약정 만료와 재약정 대응을 관리합니다.",
      menus: "회선 및 계약 관리 · 영업 추적",
      value: `${expiring.length}회선 만료 위험`,
      action: () => navigate("/circuits"),
    },
    {
      number: "03",
      title: "자동정산",
      description:
        "회선별 매출 파일을 올리면 전용회선·인터넷전용선의 매출, 임차비, 마진을 자동으로 합산합니다.",
      menus: "매출 파일 자동정산 · 정산 예정 관리",
      value: loadedRevenue
        ? `${loadedRevenue.result.lines.length.toLocaleString()}회선 합산됨`
        : "매출 파일을 올려 시작",
      action: () => navigate("/revenue"),
    },
  ];
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="section-label">운영 현황</p>
          <h3 className="mt-1 text-2xl font-semibold tracking-tight">
            오늘 확인할 영업과 약정 위험
          </h3>
        </div>
        <button onClick={() => navigate("/quotes/new")} className="btn-primary">
          + 신규 견적 등록
        </button>
      </div>
      <section className="stagger grid gap-3 lg:grid-cols-3">
        {coreAreas.map((area) => (
          <button
            key={area.number}
            onClick={area.action}
            className="surface-card lift border-l-4 border-l-signal p-5 text-left"
          >
            <div className="flex items-center justify-between">
              <p className="section-label">{area.number} 핵심 기능</p>
              <span className="text-sm text-signal">→</span>
            </div>
            <h4 className="mt-2 text-lg font-bold">{area.title}</h4>
            <p className="mt-2 text-sm leading-5 text-slate-600">
              {area.description}
            </p>
            <p className="mt-3 text-xs text-slate-500">{area.menus}</p>
            <p className="mt-4 border-t border-line pt-3 text-sm font-semibold text-navy">
              {area.value}
            </p>
          </button>
        ))}
      </section>
      <section className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <button
            key={card.label}
            onClick={card.action}
            className="surface-card lift min-h-36 p-5 text-left"
          >
            <p className="text-xs font-semibold tracking-wide text-slate-500">
              {card.label}
            </p>
            <p className="mt-3 font-serif text-3xl font-bold tracking-tight text-navy tabular-nums">
              <CountUp value={card.count} />
              <span className="ml-1 text-lg font-semibold text-slate-500">
                {card.unit}
              </span>
            </p>
            <p className="mt-3 text-xs leading-5 text-slate-500">{card.sub}</p>
          </button>
        ))}
      </section>
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="surface-card overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between">
            <h4 className="font-bold">추적 지연 견적</h4>
            <Badge tone="red">{overdue.length}건</Badge>
          </div>
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-slate-400">
              <tr>
                <th className="pb-2">견적번호</th>
                <th>고객사</th>
                <th>다음 추적일</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {overdue.slice(0, 5).map((q) => (
                <tr key={q.id} className="border-b last:border-0">
                  <td className="py-3 font-medium">{q.quoteNumber}</td>
                  <td>{customer(q.customerId)}</td>
                  <td>
                    <Badge tone="red">{q.nextFollowUpDate}</Badge>
                  </td>
                  <td>
                    <button
                      onClick={() => navigate(`/quotes/${q.id}`)}
                      className="text-blue-600"
                    >
                      보기
                    </button>
                  </td>
                </tr>
              ))}
              {!overdue.length && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">
                    지연된 견적이 없습니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div id="circuit-risk" className="surface-card overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between">
            <h4 className="font-bold">만료·무약정 회선</h4>
            <Badge tone="orange">관리 필요</Badge>
          </div>
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-slate-400">
              <tr>
                <th className="pb-2">회선번호</th>
                <th>고객사</th>
                <th>상태</th>
                <th className="text-right">남은 일수</th>
              </tr>
            </thead>
            <tbody>
              {[...expiring, ...uncontracted]
                .sort(
                  (a, b) =>
                    (getContractStatus(a.contractEndDate, today, a.status)
                      .daysRemaining ?? -999) -
                    (getContractStatus(b.contractEndDate, today, b.status)
                      .daysRemaining ?? -999),
                )
                .slice(0, 5)
                .map((c) => {
                  const s = getContractStatus(
                    c.contractEndDate,
                    today,
                    c.status,
                  );
                  return (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-3 font-medium">{c.circuitNumber}</td>
                      <td>{customer(c.customerId)}</td>
                      <td>
                        <Badge tone={s.label === "무약정" ? "red" : "orange"}>
                          {s.label}
                        </Badge>
                      </td>
                      <td className="text-right tabular-nums">
                        {s.daysRemaining ?? "-"}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="surface-card p-5">
        <h4 className="font-bold">상태별 견적 건수</h4>
        <div className="mt-5 grid grid-cols-4 gap-4 sm:grid-cols-7">
          {Object.entries(quoteCounts).map(([status, count]) => (
            <div key={status}>
              <div className="flex h-28 items-end">
                <div
                  className="bar-grow w-full rounded-t bg-gradient-to-t from-steel-700 to-steel-400"
                  style={{ height: `${Math.max(15, count * 28)}%` }}
                />
              </div>
              <p className="mt-2 text-center text-xs text-slate-500">
                {status}
              </p>
              <p className="text-center text-sm font-bold">{count}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
