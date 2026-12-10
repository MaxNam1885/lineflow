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
        label: "수익률 계산기",
        description: "약정 1·3·5년 공헌이익 비교",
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
  const { today, notice, syncStatus, user, signOut } = useApp();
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
        className={`fixed inset-y-0 z-40 w-72 border-r border-steel-900 bg-gradient-to-b from-[#16305a] via-navy to-[#0a172d] text-steel-200 transition-transform duration-300 md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="border-b border-white/10 px-6 py-6">
          <p className="text-[11px] font-semibold tracking-[.22em] text-burgundy-300">
            B2B TELECOM
          </p>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight text-white">
            LineFlow
          </h1>
          <div className="mt-2 h-0.5 w-10 rounded bg-burgundy-500" />
          <p className="mt-2 text-xs text-steel-300">
            통신 영업·회선 운영 관리
          </p>
        </div>
        <nav className="nav-scroll h-[calc(100vh-250px)] overflow-y-auto p-3">
          <NavLink
            to="/"
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `mb-3 flex items-center gap-3 rounded-md border px-4 py-3 text-sm font-semibold transition-colors ${isActive ? "border-burgundy-400/50 bg-burgundy-700/40 text-white" : "border-transparent hover:bg-white/5 hover:text-white"}`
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
                  className={`flex w-full items-center gap-3 rounded-md border px-3 py-3 text-left ${containsActive ? "border-white/10 bg-white/5" : "border-transparent hover:bg-white/5"}`}
                  onClick={() => toggleGroup(group.id)}
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded text-xs font-bold ${containsActive ? "bg-burgundy-600 text-white" : "bg-white/10 text-steel-200"}`}
                  >
                    {group.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">
                      {group.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-steel-300/80">
                      {group.description}
                    </span>
                  </span>
                  <span className="text-xs text-steel-300/80">
                    {isOpen ? "⌃" : "⌄"}
                  </span>
                </button>
                {isOpen && (
                  <div className="page-enter ml-3 mt-1 border-l border-white/10 pl-2">
                    {group.items.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `mb-0.5 block rounded-md border-l-2 px-3 py-2.5 transition-all duration-200 ${isActive ? "border-burgundy-400 bg-burgundy-700/35 text-white" : "border-transparent text-steel-200/80 hover:translate-x-0.5 hover:bg-white/5 hover:text-white"}`
                        }
                      >
                        <span className="block text-sm font-medium">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-steel-300/60">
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
        <div className="absolute inset-x-4 bottom-5 rounded-md border border-white/10 bg-black/20 p-3 text-xs leading-5 text-steel-300/80">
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
          <div className="flex items-center gap-2">
            <span
              role="status"
              title={
                syncStatus === "서버에 저장됨"
                  ? "어느 기기에서 열어도 같은 내용이 보입니다."
                  : syncStatus === "확인 중"
                    ? "서버 연결을 확인하고 있습니다."
                    : "서버에 연결되지 않아 이 브라우저에만 저장합니다."
              }
              className={`hidden items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold sm:inline-flex ${syncStatus === "서버에 저장됨" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : syncStatus === "확인 중" ? "border-line bg-chrome text-slate-500" : "border-orange-200 bg-orange-50 text-orange-700"}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${syncStatus === "서버에 저장됨" ? "bg-emerald-500" : syncStatus === "확인 중" ? "bg-slate-400" : "bg-orange-500"}`}
              />
              {syncStatus}
            </span>
            {user && (
              <span className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-3 py-1.5 text-xs text-slate-600">
                <span
                  className="hidden max-w-[180px] truncate sm:inline"
                  title={user}
                >
                  {user}
                </span>
                <button
                  className="font-semibold text-signal hover:underline"
                  onClick={signOut}
                >
                  로그아웃
                </button>
              </span>
            )}
            <div className="rounded-md border border-line bg-chrome px-3 py-2 text-sm font-medium text-slate-600">
              오늘 · {today}
            </div>
          </div>
        </header>
        {notice && <div className="notice mx-4 mt-5 sm:mx-8">{notice}</div>}
        {/* 화면이 바뀔 때마다 내용이 아래에서 떠오르며 나타난다 */}
        <div key={pathname} className="page-enter p-4 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
