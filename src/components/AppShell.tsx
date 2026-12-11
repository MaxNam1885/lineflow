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
  if (pathname.startsWith("/customers")) return items[0];
  return [...items, settings].find(
    (item) => pathname === item.to || pathname.startsWith(`${item.to}/`),
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { notice, syncStatus, user, signOut } = useApp();
  const { pathname } = useLocation();
  const section = sectionOf(pathname);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navClass = (active: boolean) =>
    `flex min-h-11 items-center rounded-lg px-3.5 text-[15px] ${active ? "bg-teal-50 font-bold text-teal-800" : "font-medium text-sage-600 hover:bg-sage-100 hover:text-ink"}`;
  const saved = syncStatus === "서버에 저장됨";
  const checking = syncStatus === "확인 중";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {mobileOpen && (
        <button
          aria-label="메뉴 닫기"
          className="fixed inset-0 z-30 bg-sage-900/30 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 z-40 flex w-56 flex-col border-r border-line bg-white transition-transform duration-200 md:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-14 items-center px-5">
          <NavLink
            to="/quotes"
            onClick={() => setMobileOpen(false)}
            className="text-xl font-extrabold tracking-tight text-teal-700"
          >
            LineFlow
          </NavLink>
        </div>
        <nav aria-label="주 메뉴" className="flex-1 space-y-1 px-3 pt-2">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              aria-current={section?.to === item.to ? "page" : undefined}
              className={() => navClass(section?.to === item.to)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-line px-3 py-3">
          <NavLink
            to={settings.to}
            onClick={() => setMobileOpen(false)}
            className={() => navClass(section?.to === settings.to)}
          >
            {settings.label}
          </NavLink>
        </div>
      </aside>
      <main className="md:ml-56">
        {/* 작은 보조 영역: 저장 상태와 계정 */}
        <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-white px-4 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-label="메뉴 열기"
              aria-expanded={mobileOpen}
              className="btn-secondary h-10 w-10 px-0 md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              ☰
            </button>
            <span className="text-lg font-extrabold tracking-tight text-teal-700 md:hidden">
              LineFlow
            </span>
          </div>
          <div className="flex items-center gap-4 text-[13px]">
            <span
              role="status"
              title={
                saved
                  ? "어느 기기에서 열어도 같은 내용이 보입니다."
                  : checking
                    ? "서버 연결을 확인하고 있습니다."
                    : "서버에 연결되지 않아 이 브라우저에만 저장합니다."
              }
              className={`inline-flex items-center gap-1.5 font-semibold ${saved ? "text-teal-700" : checking ? "text-sage-500" : "text-orange-700"}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${saved ? "bg-teal-500" : checking ? "bg-sage-300" : "bg-orange-500"}`}
              />
              {syncStatus}
            </span>
            {user && (
              <span className="inline-flex items-center gap-3 text-sage-600">
                <span
                  className="hidden max-w-[160px] truncate sm:inline"
                  title={user}
                >
                  {user}
                </span>
                <button className="link" onClick={signOut}>
                  로그아웃
                </button>
              </span>
            )}
          </div>
        </header>
        {notice && <div className="notice mx-4 mt-5 sm:mx-8">{notice}</div>}
        <div key={pathname} className="page-enter px-4 py-6 sm:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
