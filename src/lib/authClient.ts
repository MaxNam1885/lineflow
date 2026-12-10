/** 가입·로그인 서버와 주고받는 부분. 비밀번호는 서버로 보낼 뿐 브라우저에 저장하지 않는다. */

export type SessionState =
  | { kind: "signedIn"; username: string }
  | { kind: "signedOut" }
  /** 서버가 없는 곳(내 컴퓨터 미리보기 등). 로그인 없이 브라우저 저장으로 쓴다. */
  | { kind: "noServer" }
  | { kind: "error" };

export async function checkSession(
  fetchFn: typeof fetch,
): Promise<SessionState> {
  let response: Response;
  try {
    response = await fetchFn("/api/auth/me", {
      headers: { accept: "application/json" },
    });
  } catch {
    return { kind: "noServer" };
  }
  if (response.status === 401) return { kind: "signedOut" };
  if (response.status >= 500) return { kind: "error" };
  if (!response.ok) return { kind: "noServer" };
  try {
    const body = (await response.json()) as { username?: unknown };
    if (typeof body?.username === "string")
      return { kind: "signedIn", username: body.username };
  } catch {
    // JSON 이 아니면 서버가 없는 곳이다.
  }
  return { kind: "noServer" };
}

export type SubmitResult =
  { ok: true; username: string } | { ok: false; error: string };

const GENERIC = "서버에 연결하지 못했습니다. 잠시 뒤에 다시 해 주세요.";

export async function submitCredentials(
  fetchFn: typeof fetch,
  action: "login" | "signup",
  username: string,
  password: string,
): Promise<SubmitResult> {
  try {
    const response = await fetchFn(`/api/auth/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const body = (await response.json()) as {
      username?: unknown;
      error?: unknown;
    };
    if (response.ok && typeof body.username === "string")
      return { ok: true, username: body.username };
    return {
      ok: false,
      error: typeof body.error === "string" ? body.error : GENERIC,
    };
  } catch {
    return { ok: false, error: GENERIC };
  }
}

export async function signOutRequest(fetchFn: typeof fetch): Promise<void> {
  try {
    await fetchFn("/api/auth/logout", { method: "POST" });
  } catch {
    // 연결이 안 돼도 화면 쪽 정리는 계속한다.
  }
}
