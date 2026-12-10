import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  checkSession,
  submitCredentials,
  type SessionState,
} from "../lib/authClient";

type Mode = "login" | "signup";

function LoginPage({ onDone }: { onDone: (username: string) => void }) {
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (mode === "signup" && password !== confirm) {
      setError("비밀번호 확인이 서로 다릅니다.");
      return;
    }
    setBusy(true);
    setError("");
    const result = await submitCredentials(
      window.fetch.bind(window),
      mode,
      username,
      password,
    );
    setBusy(false);
    if (result.ok) onDone(result.username);
    else setError(result.error);
  };
  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setConfirm("");
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="flex flex-col justify-between bg-gradient-to-b from-[#16305a] via-navy to-[#0a172d] px-8 py-10 text-steel-200 lg:w-[44%] lg:px-14 lg:py-16">
        <div>
          <p className="text-[11px] font-semibold tracking-[.22em] text-burgundy-300">
            B2B TELECOM
          </p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight text-white">
            LineFlow
          </h1>
          <div className="mt-3 h-0.5 w-12 rounded bg-burgundy-500" />
          <p className="mt-4 max-w-sm text-sm leading-6 text-steel-200">
            통신회선 영업 담당자를 위한 견적·수익률·정산 도구
          </p>
        </div>
        <ul className="stagger mt-10 hidden space-y-3 text-sm lg:block">
          {[
            ["수익률 계산기", "약정 1·3·5년의 공헌이익과 투자회수기간 비교"],
            ["매출 파일 자동정산", "매출·임차비·마진을 파일 하나로 합산"],
            ["기술팀 투자비 요청", "견적 요청 글에서 조건을 뽑아 요청 작성"],
          ].map(([title, text]) => (
            <li
              key={title}
              className="rounded-lg border border-white/10 bg-white/5 px-4 py-3"
            >
              <p className="font-semibold text-white">{title}</p>
              <p className="mt-0.5 text-xs text-steel-300">{text}</p>
            </li>
          ))}
        </ul>
      </aside>
      <main className="flex flex-1 items-center justify-center bg-canvas px-5 py-10">
        <form
          onSubmit={submit}
          className="surface-card page-enter w-full max-w-sm p-7"
        >
          <p className="section-label">
            {mode === "login" ? "sign in" : "sign up"}
          </p>
          <h2 className="mt-1 text-2xl font-bold">
            {mode === "login" ? "로그인" : "회원가입"}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {mode === "login"
              ? "아이디와 비밀번호를 입력해 주세요."
              : "가입하면 내 데이터가 따로 저장됩니다."}
          </p>
          <label className="mt-5 block">
            <span className="label">아이디</span>
            <input
              className="input"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            {mode === "signup" && (
              <span className="mt-1 block text-xs text-slate-500">
                영문 소문자·숫자·밑줄 3~20자. 실명이나 메일 주소는 쓰지 않는
                것을 권합니다.
              </span>
            )}
          </label>
          <label className="mt-4 block">
            <span className="label">비밀번호</span>
            <input
              className="input"
              type="password"
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === "signup" && (
              <span className="mt-1 block text-xs text-slate-500">
                8자 이상. 다른 곳에서 쓰는 비밀번호는 피해 주세요. 비밀번호 찾기
                기능이 없으니 잊지 않게 보관해 주세요.
              </span>
            )}
          </label>
          {mode === "signup" && (
            <label className="mt-4 block">
              <span className="label">비밀번호 확인</span>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="mt-4 text-sm font-semibold text-red-600">
              {error}
            </p>
          )}
          <button className="btn-primary mt-6 w-full" disabled={busy}>
            {busy
              ? "확인 중..."
              : mode === "login"
                ? "로그인"
                : "가입하고 시작"}
          </button>
          <p className="mt-5 text-center text-sm text-slate-600">
            {mode === "login" ? "처음이신가요? " : "이미 계정이 있나요? "}
            <button
              type="button"
              className="font-semibold text-signal hover:underline"
              onClick={() => switchMode(mode === "login" ? "signup" : "login")}
            >
              {mode === "login" ? "회원가입" : "로그인"}
            </button>
          </p>
        </form>
      </main>
    </div>
  );
}

/** 로그인돼 있을 때만 안쪽 화면을 보여 준다. 서버가 없는 곳에서는 그대로 통과시킨다. */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    checkSession(window.fetch.bind(window)).then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (state === null)
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="w-48">
          <div className="progress-indeterminate" />
        </div>
      </div>
    );
  if (state.kind === "signedOut")
    return (
      <LoginPage
        onDone={(username) => setState({ kind: "signedIn", username })}
      />
    );
  if (state.kind === "error")
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
        <p className="text-sm text-slate-700">
          서버가 응답하지 않습니다. 잠시 뒤에 다시 해 주세요.
        </p>
        <button
          className="btn-secondary"
          onClick={() => {
            setState(null);
            setAttempt((n) => n + 1);
          }}
        >
          다시 시도
        </button>
      </div>
    );
  return <>{children}</>;
}
