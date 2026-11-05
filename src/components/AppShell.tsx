import { NavLink, useLocation } from "react-router-dom";
import { useApp } from "../context/AppContext";
const menus = [
  { to: "/", label: "대시보드", icon: "▦" },
  { to: "/quotes", label: "견적 관리", icon: "▤" },
  { to: "/simulator", label: "손익 계산", icon: "▣" },
  { to: "/tracking", label: "영업 추적", icon: "◌" },
  { to: "/circuits", label: "회선 및 재약정", icon: "⌁" },
  { to: "/data", label: "데이터 관리", icon: "⚙" },
];
export function AppShell({ children }: { children: React.ReactNode }) {
  const { today, notice } = useApp();
  const title =
    menus.find((m) => m.to === useLocation().pathname)?.label ?? "LineFlow";
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <aside className="fixed inset-y-0 w-64 bg-navy text-slate-300">
        <div className="border-b border-slate-700 px-6 py-7">
          <p className="text-xs font-semibold tracking-[.18em] text-blue-300">
            B2B TELECOM
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">LineFlow</h1>
          <p className="mt-1 text-xs text-slate-400">통신회선 통합 관리</p>
        </div>
        <nav className="p-3">
          {menus.map((menu) => (
            <NavLink
              key={menu.to}
              to={menu.to}
              className={({ isActive }) =>
                `mb-1 flex items-center gap-3 rounded-md px-4 py-3 text-sm font-medium ${isActive ? "bg-blue-600 text-white shadow" : "hover:bg-slate-800 hover:text-white"}`
              }
            >
              <span>{menu.icon}</span>
              <span>{menu.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="absolute inset-x-4 bottom-5 rounded-md border border-slate-700 p-3 text-xs text-slate-400">
          가상 데이터 기반 교육용 MVP
          <br />
          VAT 별도 · 실제 계약 데이터 미사용
        </div>
      </aside>
      <main className="ml-64">
        <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-8">
          <div>
            <h2 className="text-xl font-bold">{title}</h2>
            <p className="text-xs text-slate-500">
              가상 데이터 기반 교육용 MVP
            </p>
          </div>
          <div className="rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-600">
            오늘 · {today}
          </div>
        </header>
        {notice && (
          <div className="mx-8 mt-5 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            {notice}
          </div>
        )}
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
