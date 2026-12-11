import { NavLink, useLocation } from "react-router-dom";
import { useState } from "react";
import { useApp } from "../context/AppContext";

/** 화면은 네 개뿐이다. 실제 업무 순서대로 둔다. */
const items = [
  { to: "/quotes", label: "견적" },
  { to: "/simulator", label: "수익률 계산기" },
  { to: "/circuits", label: "회선·계약" },
  { to: "/revenue", label: "매출 정산" },
];
const settings = { to: "/data", label: "설정" };

function sectionOf(pathname: string) {
  return [...items, settings].find(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { notice, syncStatus, user, signOut } = useApp();
  const { pathname } = useLocation();
  const section = sectionOf(pathname);
  const [mobileOpen, setMobileOpen] = useState(false);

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
        className={`fixed inset-y-0 z-40 flex w-52 flex-col border-r border-steel-900 bg-gradient-to-b from-[#16305a] via-navy to-[#0a172d] text-steel-200 transition-transform duration-300 md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="px-6 pb-6 pt-6">
          <h1 className="text-xl font-bold tracking-tight text-white">
            LineFlow
          </h1>
          <div className="mt-2 h-0.5 w-8 rounded bg-burgundy-500" />
        </div>
        <nav className="flex-1 px-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={() =>
                `mb-1 block rounded-md border-l-2 px-4 py-3 text-sm font-semibold transition-colors ${section?.to === item.to ? "border-burgundy-400 bg-burgundy-700/40 text-white" : "border-transparent text-steel-200/90 hover:bg-white/5 hover:text-white"}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 px-6 py-4 text-xs text-steel-300/70">
          <NavLink
            to={settings.to}
            onClick={() => setMobileOpen(false)}
            className="hover:text-white"
          >
            {settings.label}
          </NavLink>
          <span className="mx-2">·</span>
          가상 데이터
        </div>
      </aside>
      <main className="md:ml-52">
        <header className="flex h-16 items-center justify-between border-b border-line bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="메뉴 열기"
              className="btn-secondary h-9 w-9 px-0 md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              ☰
            </button>
            <h2 className="text-lg font-bold tracking-tight">
              {section?.label ?? "LineFlow"}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <span
              role="status"
              title={
                syncStatus === "서버에 저장됨"
                  ? "어느 기기에서 열어도 같은 내용이 보입니다."
                  : syncStatus === "확인 중"
                    ? "서버 연결을 확인하고 있습니다."
                    : "서버에 연결되지 않아 이 브라우저에만 저장합니다."
              }
              className={`hidden items-center gap-1.5 text-xs font-semibold sm:inline-flex ${syncStatus === "서버에 저장됨" ? "text-emerald-700" : syncStatus === "확인 중" ? "text-slate-500" : "text-orange-700"}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${syncStatus === "서버에 저장됨" ? "bg-emerald-500" : syncStatus === "확인 중" ? "bg-slate-400" : "bg-orange-500"}`}
              />
              {syncStatus}
            </span>
            {user && (
              <span className="inline-flex items-center gap-2 text-xs text-slate-600">
                <span
                  className="hidden max-w-[160px] truncate sm:inline"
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
