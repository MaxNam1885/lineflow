import { NavLink, useLocation } from "react-router-dom";
import { useState } from "react";
import { useApp } from "../context/AppContext";

const coreGroups = [
  {
    id: "sales",
    number: "01",
    label: "영업·견적",
    icon: "▤",
    description: "기회 발굴부터 견적 제출과 후속 활동까지",
    items: [
      { to: "/quotes", label: "견적 관리", description: "견적·수익성·비교" },
      {
        to: "/tech-requests",
        label: "기술팀 요청 현황",
        description: "투자비 요청·회신 대기",
      },
      {
        to: "/pipeline",
        label: "영업 파이프라인",
        description: "단계별 기회 현황",
      },
      {
        to: "/tracking",
        label: "영업 추적",
        description: "후속 활동·지연 관리",
      },
    ],
  },
  {
    id: "circuit",
    number: "02",
    label: "회선·계약",
    icon: "⌁",
    description: "개통 회선, 약정 만료와 기술 검토 관리",
    items: [
      {
        to: "/circuits",
        label: "회선 및 계약 관리",
        description: "약정·재약정·위험",
      },
      {
        to: "/surveys",
        label: "기술심사 관리",
        description: "기술 검토 가능 여부",
      },
    ],
  },
  {
    id: "profit",
    number: "03",
    label: "수익·정산",
    icon: "₩",
    description: "수주 결과와 예상 수익·정산을 검증",
    items: [
      {
        to: "/quote-analysis",
        label: "수주·실주 분석",
        description: "결과 원인 분석",
      },
      {
        to: "/simulator",
        label: "손익 계산",
        description: "견적 수익성 시뮬레이션",
      },
      {
        to: "/revenue",
        label: "매출 파일 자동정산",
        description: "매출 파일 → 매출·임차비·마진",
      },
      {
        to: "/settlements",
        label: "정산 예정 관리",
        description: "월별 예상 매출·원가",
      },
      { to: "/data", label: "데이터 관리", description: "샘플 데이터·설정" },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { today, notice } = useApp();
  const { pathname } = useLocation();
  const activeGroup = coreGroups.find((group) =>
    group.items.some((item) => item.to === pathname),
  );
  const [expanded, setExpanded] = useState(activeGroup?.id ?? "sales");
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeItem = coreGroups
    .flatMap((group) => group.items)
    .find((item) => item.to === pathname);
  const title =
    pathname === "/" ? "대시보드" : (activeItem?.label ?? "LineFlow");
  const toggleGroup = (id: string) =>
    setExpanded((current) => (current === id ? "" : id));

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {mobileOpen && (
        <button
          aria-label="메뉴 닫기"
          className="fixed inset-0 z-30 bg-slate-950/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 z-40 w-72 border-r border-slate-800 bg-navy text-slate-300 transition-transform md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="border-b border-slate-700 px-6 py-6">
          <p className="text-[11px] font-semibold tracking-[.18em] text-cyan-300">
            B2B TELECOM
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">LineFlow</h1>
          <p className="mt-1 text-xs text-slate-400">
            통신 영업·회선 운영 관리
          </p>
        </div>
        <nav className="h-[calc(100vh-156px)] overflow-y-auto p-3">
          <NavLink
            to="/"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `mb-3 flex items-center gap-3 rounded-md border px-4 py-3 text-sm font-semibold ${isActive ? "border-cyan-400/30 bg-slate-800 text-white" : "border-transparent hover:bg-slate-800 hover:text-white"}`
            }
          >
            <span>▦</span>
            <span>대시보드</span>
          </NavLink>
          {coreGroups.map((group) => {
            const isOpen =
              expanded === group.id || activeGroup?.id === group.id;
            const containsActive = activeGroup?.id === group.id;
            return (
              <section className="mb-2" key={group.id}>
                <button
                  aria-expanded={isOpen}
                  className={`flex w-full items-center gap-3 rounded-md border px-3 py-3 text-left ${containsActive ? "border-cyan-400/20 bg-slate-800/80" : "border-transparent hover:bg-slate-800"}`}
                  onClick={() => toggleGroup(group.id)}
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded bg-slate-700 text-xs font-bold text-cyan-200">
                    {group.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">
                      {group.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                      {group.description}
                    </span>
                  </span>
                  <span className="text-xs text-slate-400">
                    {isOpen ? "⌃" : "⌄"}
                  </span>
                </button>
                {isOpen && (
                  <div className="ml-3 mt-1 border-l border-slate-700 pl-2">
                    {group.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `mb-0.5 block rounded-md px-3 py-2.5 ${isActive ? "bg-cyan-400/10 text-cyan-200" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`
                        }
                      >
                        <span className="block text-sm font-medium">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {item.description}
                        </span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </nav>
        <div className="absolute inset-x-4 bottom-5 rounded-md border border-slate-700 bg-slate-900/40 p-3 text-xs leading-5 text-slate-400">
          가상 데이터 기반 교육용 MVP
          <br />
          VAT 별도 · 실제 계약 데이터 미사용
        </div>
      </aside>
      <main className="md:ml-72">
        <header className="flex h-[76px] items-center justify-between border-b border-line bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="메뉴 열기"
              className="btn-secondary h-9 w-9 px-0 md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              ☰
            </button>
            <div>
              <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                {title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {activeGroup
                  ? `${activeGroup.number} · ${activeGroup.label} 업무 영역`
                  : "가상 데이터 기반 교육용 MVP"}
              </p>
            </div>
          </div>
          <div className="rounded-md border border-line bg-chrome px-3 py-2 text-sm font-medium text-slate-600">
            오늘 · {today}
          </div>
        </header>
        {notice && (
          <div className="mx-4 mt-5 rounded-md border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900 sm:mx-8">
            {notice}
          </div>
        )}
        <div className="p-4 sm:p-8">{children}</div>
      </main>
    </div>
  );
}
